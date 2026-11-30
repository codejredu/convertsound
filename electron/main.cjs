// תהליך ראשי של Electron: חלון, הגדרות, ושירותי הבינה המלאכותית
// תמלול + תרגום: Google Gemini (מסלול חינמי, דורש מפתח חינמי מ-Google AI Studio)
// הקראה: קולות Microsoft Edge (חינם, ללא מפתח)
const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
const FALLBACK_VOICES = require('./voices-fallback.cjs');

const isDev = process.argv.includes('--dev');
const GEMINI_BASE = 'https://generativelanguage.googleapis.com';
const INLINE_LIMIT = 14 * 1024 * 1024; // מעל זה מעלים דרך Files API (מגבלת בקשה של 20MB אחרי קידוד)
const TTS_CHUNK_CHARS = 2500;

const DEFAULT_SETTINGS = { geminiModel: 'gemini-3.8-flash' };

const MIME = {
  mp3: 'audio/mp3', mpeg: 'audio/mp3', mpga: 'audio/mp3',
  wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
  aac: 'audio/aac', m4a: 'audio/aac', aiff: 'audio/aiff',
  mp4: 'audio/mp4', webm: 'audio/webm',
};

let mainWindow;
let lastAudio = null;
let voicesCache = null;

// ---------- הגדרות (המפתח נשמר מוצפן על המחשב) ----------
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

async function readRaw() {
  try {
    return JSON.parse(await fs.readFile(settingsPath(), 'utf8'));
  } catch {
    return {};
  }
}

async function loadSettings() {
  const raw = await readRaw();
  let apiKey = '';
  if (raw.geminiKeyEnc) {
    try {
      const buf = Buffer.from(raw.geminiKeyEnc, 'base64');
      apiKey = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
    } catch {
      apiKey = '';
    }
  }
  return { ...DEFAULT_SETTINGS, geminiModel: raw.geminiModel || DEFAULT_SETTINGS.geminiModel, apiKey };
}

async function saveSettings({ apiKey, geminiModel }) {
  const raw = await readRaw();
  if (apiKey) {
    const enc = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(apiKey) : Buffer.from(apiKey, 'utf8');
    raw.geminiKeyEnc = enc.toString('base64');
  }
  raw.geminiModel = geminiModel || DEFAULT_SETTINGS.geminiModel;
  await fs.mkdir(path.dirname(settingsPath()), { recursive: true });
  await fs.writeFile(settingsPath(), JSON.stringify(raw, null, 2), 'utf8');
}

function progress(text) {
  mainWindow?.webContents.send('progress', text);
}

// ---------- Gemini ----------
async function geminiFetch(url, options = {}) {
  const s = await loadSettings();
  if (!s.apiKey) throw new Error('חסר מפתח Gemini. יש להזין אותו במסך ההגדרות.');
  const res = await fetch(url, {
    ...options,
    headers: { 'x-goog-api-key': s.apiKey, ...(options.headers || {}) },
  });
  if (!res.ok) {
    let msg = await res.text();
    try {
      msg = JSON.parse(msg).error?.message || msg;
    } catch {}
    if (res.status === 429) {
      throw new Error('הגעת למכסת השימוש החינמית של Gemini (לדקה או ליום). המתן מעט ונסה שוב.');
    }
    if (res.status === 400 && /API key/i.test(msg)) throw new Error('מפתח ה-Gemini אינו תקין. בדוק אותו במסך ההגדרות.');
    if (res.status === 404) throw new Error(`המודל לא נמצא. נסה לשנות את שם המודל בהגדרות (למשל gemini-flash-latest). (${msg.slice(0, 200)})`);
    throw new Error(`שגיאה מ-Gemini (${res.status}): ${msg.slice(0, 400)}`);
  }
  return res;
}

async function generate(parts, systemText) {
  const s = await loadSettings();
  const body = { contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2 } };
  if (systemText) body.systemInstruction = { parts: [{ text: systemText }] };
  const res = await geminiFetch(`${GEMINI_BASE}/v1beta/models/${s.geminiModel}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  const cand = data.candidates?.[0];
  if (!cand) {
    const reason = data.promptFeedback?.blockReason;
    throw new Error(reason ? `הבקשה נחסמה (${reason}).` : 'לא התקבלה תשובה מ-Gemini.');
  }
  return (cand.content?.parts || []).map((p) => p.text || '').join('').trim();
}

// העלאת קובץ גדול ל-Gemini Files API (עד 2GB)
async function uploadFile(buf, mimeType, displayName) {
  progress('מעלה את הקובץ...');
  const start = await geminiFetch(`${GEMINI_BASE}/upload/v1beta/files`, {
    method: 'POST',
    headers: {
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(buf.length),
      'X-Goog-Upload-Header-Content-Type': mimeType,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: displayName } }),
  });
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!uploadUrl) throw new Error('העלאת הקובץ נכשלה.');
  const up = await geminiFetch(uploadUrl, {
    method: 'POST',
    headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
    body: buf,
  });
  let file = (await up.json()).file;
  // המתנה עד שהקובץ מעובד
  for (let i = 0; i < 60 && file.state === 'PROCESSING'; i++) {
    progress('הקובץ בעיבוד אצל Google...');
    await new Promise((r) => setTimeout(r, 2000));
    file = await (await geminiFetch(`${GEMINI_BASE}/v1beta/${file.name}`)).json();
  }
  if (file.state === 'FAILED') throw new Error('Google לא הצליח לעבד את הקובץ.');
  return file;
}

// ---------- קולות Edge ----------
const escapeXml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

function splitText(text, max) {
  const parts = [];
  let current = '';
  const sentences = text.match(/[^.!?。！？\n]+[.!?。！？]*\s*|\n+/g) || [text];
  for (const s of sentences) {
    if ((current + s).length > max && current) {
      parts.push(current.trim());
      current = '';
    }
    if (s.length > max) {
      for (let i = 0; i < s.length; i += max) parts.push(s.slice(i, i + max));
    } else {
      current += s;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts.filter(Boolean);
}

async function getVoices() {
  if (voicesCache) return voicesCache;
  try {
    const tts = new MsEdgeTTS();
    const list = await tts.getVoices();
    voicesCache = list.map((v) => ({ id: v.ShortName, locale: v.Locale, gender: v.Gender }));
  } catch {
    voicesCache = FALLBACK_VOICES; // אם אין חיבור לרשימה המלאה
  }
  return voicesCache;
}

async function synthesize(text, voice, rate, pitch) {
  const chunks = splitText(text, TTS_CHUNK_CHARS);
  if (!chunks.length) throw new Error('אין טקסט להקראה.');
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  const buffers = [];
  try {
    for (let i = 0; i < chunks.length; i++) {
      progress(chunks.length > 1 ? `מייצר הקראה: חלק ${i + 1} מתוך ${chunks.length}...` : 'מייצר הקראה...');
      const { audioStream } = await tts.toStream(escapeXml(chunks[i]), { rate, pitch });
      for await (const c of audioStream) buffers.push(c);
    }
  } catch (e) {
    throw new Error(`יצירת ההקראה נכשלה. בדוק את החיבור לאינטרנט ונסה שוב. (${e.message || e})`);
  } finally {
    tts.close();
  }
  const out = Buffer.concat(buffers);
  if (!out.length) throw new Error('לא התקבל קול מהשירות. נסה קול אחר.');
  return out;
}

// ---------- חלון ----------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 850,
    minWidth: 800,
    minHeight: 600,
    title: 'מקריא קולי',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  if (isDev) mainWindow.loadURL('http://localhost:5173');
  else mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

// ---------- ערוצי תקשורת עם הממשק ----------
ipcMain.handle('settings:get', async () => {
  const { apiKey, ...rest } = await loadSettings();
  return { ...rest, hasKey: Boolean(apiKey) };
});

ipcMain.handle('settings:save', async (_e, data) => {
  await saveSettings(data);
  return true;
});

ipcMain.handle('open-external', (_e, url) => shell.openExternal(url));

ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(mainWindow, {
    title: 'בחירת קובץ קול',
    properties: ['openFile'],
    filters: [{ name: 'קבצי קול', extensions: Object.keys(MIME) }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const filePath = r.filePaths[0];
  const stat = await fs.stat(filePath);
  return { path: filePath, name: path.basename(filePath), size: stat.size };
});

ipcMain.handle('file:read', async (_e, filePath) => (await fs.readFile(filePath)).toString('base64'));

ipcMain.handle('tts:voices', () => getVoices());

// שלב 1: תמלול
ipcMain.handle('ai:transcribe', async (_e, { filePath, languageName }) => {
  const buf = await fs.readFile(filePath);
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const mimeType = MIME[ext] || 'audio/mp3';
  let audioPart;
  if (buf.length > INLINE_LIMIT) {
    const file = await uploadFile(buf, mimeType, path.basename(filePath));
    audioPart = { file_data: { mime_type: file.mimeType || mimeType, file_uri: file.uri } };
  } else {
    audioPart = { inline_data: { mime_type: mimeType, data: buf.toString('base64') } };
  }
  progress('מתמלל...');
  const langHint = languageName ? ` The spoken language is ${languageName}.` : '';
  return generate(
    [
      audioPart,
      {
        text:
          `Transcribe this audio verbatim, in the original spoken language.${langHint} ` +
          'Output only the transcript text with natural punctuation and paragraph breaks. ' +
          'No timestamps, no speaker labels, no notes or commentary.',
      },
    ]
  );
});

// שלב 2: תרגום
ipcMain.handle('ai:translate', async (_e, { text, targetLanguage }) => {
  progress('מתרגם...');
  return generate(
    [{ text }],
    `You are a professional translator. Translate the user's text into ${targetLanguage}. ` +
      'Keep the meaning, tone and paragraph breaks. The text will be read aloud, so it should sound natural when spoken. ' +
      'Return only the translated text, with no notes or explanations.'
  );
});

// שלב 3: הקראה
ipcMain.handle('ai:speak', async (_e, { text, voice, rate, pitch, keep = true }) => {
  const audio = await synthesize(text, voice, rate, pitch);
  if (keep) lastAudio = audio;
  return audio.toString('base64');
});

// שמירת קבצים
ipcMain.handle('file:saveAudio', async (_e, defaultName) => {
  if (!lastAudio) throw new Error('עדיין אין הקראה לשמירה.');
  const r = await dialog.showSaveDialog(mainWindow, {
    title: 'שמירת קובץ ההקראה',
    defaultPath: defaultName,
    filters: [{ name: 'MP3', extensions: ['mp3'] }],
  });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, lastAudio);
  return r.filePath;
});

ipcMain.handle('file:saveText', async (_e, { text, defaultName }) => {
  const r = await dialog.showSaveDialog(mainWindow, {
    title: 'שמירת הטקסט',
    defaultPath: defaultName,
    filters: [{ name: 'טקסט', extensions: ['txt'] }],
  });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, '﻿' + text, 'utf8'); // BOM כדי שעברית תיפתח נכון ב-Notepad
  return r.filePath;
});
