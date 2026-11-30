// כל הקריאות ל-Google Gemini: תמלול, תרגום והקראה.
// הכול רץ בדפדפן של המשתמש. המפתח נשמר רק בדפדפן שלו ונשלח רק ל-Google.

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const STORAGE_KEY = 'voice-reader-settings';
export const INLINE_LIMIT = 14 * 1024 * 1024; // מגבלת בקשה של 20MB אחרי קידוד
const TTS_CHUNK_CHARS = 2500;

export const DEFAULTS = {
  apiKey: '',
  textModel: 'gemini-3.8-flash',
  ttsModel: 'gemini-3.1-flash-tts-preview',
};

export function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* דפדפן שחוסם אחסון: ההגדרות יישמרו רק עד סגירת הדף */
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function retrySeconds(data) {
  const d = data?.error?.details?.find((x) => x.retryDelay)?.retryDelay;
  return d ? Math.ceil(parseFloat(d)) + 1 : 30;
}

// מודלים חלופיים, כשהמודל הראשי עמוס או לא זמין
const TEXT_FALLBACKS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
const TTS_FALLBACKS = ['gemini-2.5-flash-preview-tts'];
const BUSY_WAITS = [4, 8, 15]; // שניות המתנה בין ניסיונות כשהשרת עמוס

class GeminiError extends Error {
  constructor(message, { overloaded = false, notFound = false } = {}) {
    super(message);
    this.overloaded = overloaded;
    this.notFound = notFound;
  }
}

async function countdown(seconds, text, onStatus) {
  for (let s = seconds; s > 0; s--) {
    onStatus?.(text(s));
    await sleep(1000);
  }
}

async function callModel(settings, model, body, onStatus) {
  let busyTries = 0;
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.apiKey },
        body: JSON.stringify(body),
      });
    } catch {
      throw new GeminiError('אין חיבור ל-Google. בדקו את החיבור לאינטרנט.');
    }
    if (res.ok) return res.json();

    const raw = await res.text();
    let data;
    let msg = raw;
    try {
      data = JSON.parse(raw);
      msg = data.error?.message || raw;
    } catch {}

    // השרתים של Google עמוסים: ממתינים ומנסים שוב
    if (res.status >= 500) {
      if (busyTries < BUSY_WAITS.length) {
        const wait = BUSY_WAITS[busyTries++];
        await countdown(wait, (s) => `השרתים של Google עמוסים כרגע. ממשיך לנסות בעוד ${s} שניות (ניסיון ${busyTries + 1})`, onStatus);
        continue;
      }
      throw new GeminiError('השרתים של Google עמוסים כרגע.', { overloaded: true });
    }
    if (res.status === 429) {
      if (/per ?day|PerDay/i.test(msg)) {
        throw new GeminiError('הגעת למכסה היומית החינמית של Gemini. אפשר להמשיך מחר.');
      }
      if (attempt < 3) {
        await countdown(retrySeconds(data), (s) => `הגעת למכסה לדקה. ממשיך בעוד ${s} שניות...`, onStatus);
        continue;
      }
      throw new GeminiError('יותר מדי בקשות ל-Gemini. המתינו דקה ונסו שוב.');
    }
    if (/API key/i.test(msg)) throw new GeminiError('מפתח ה-Gemini אינו תקין. בדקו אותו במסך ההגדרות.');
    if (res.status === 404) {
      throw new GeminiError(`המודל "${model}" לא נמצא. אפשר לשנות את שם המודל בהגדרות המתקדמות.`, { notFound: true });
    }
    throw new GeminiError(`שגיאה מ-Gemini (${res.status}): ${msg.slice(0, 300)}`);
  }
}

// מנסה את המודל הראשי, ואם הוא עמוס עובר למודל חלופי
async function generate(settings, model, body, onStatus, fallbacks = []) {
  if (!settings.apiKey) throw new GeminiError('חסר מפתח Gemini. יש להזין אותו במסך ההגדרות.');
  const models = [model, ...fallbacks.filter((m) => m !== model)];
  let firstError;
  for (let i = 0; i < models.length; i++) {
    try {
      if (i > 0) onStatus?.('המודל הראשי עמוס, ממשיך עם מודל חלופי...');
      return await callModel(settings, models[i], body, onStatus);
    } catch (e) {
      firstError = firstError || e;
      const canSwitch = e.overloaded || (i > 0 && e.notFound);
      if (!canSwitch || i === models.length - 1) break;
    }
  }
  if (firstError?.overloaded) {
    throw new GeminiError('השרתים של Google עמוסים כרגע ולא הצלחנו גם אחרי כמה ניסיונות. נסו שוב בעוד כמה דקות.');
  }
  throw firstError;
}

function firstCandidate(data) {
  const cand = data.candidates?.[0];
  if (!cand) {
    const reason = data.promptFeedback?.blockReason;
    throw new Error(reason ? `הבקשה נחסמה (${reason}).` : 'לא התקבלה תשובה מ-Gemini.');
  }
  return cand;
}

const textOf = (data) =>
  (firstCandidate(data).content?.parts || []).map((p) => p.text || '').join('').trim();

const MIME = {
  mp3: 'audio/mp3', mpeg: 'audio/mp3', mpga: 'audio/mp3', wav: 'audio/wav', ogg: 'audio/ogg',
  flac: 'audio/flac', aac: 'audio/aac', m4a: 'audio/aac', aiff: 'audio/aiff', webm: 'audio/webm', mp4: 'audio/mp4',
};

export function mimeOf(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  return MIME[ext] || file.type || 'audio/mp3';
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(new Error('לא ניתן לקרוא את הקובץ.'));
    r.readAsDataURL(file);
  });
}

// שלב 1: תמלול
export async function transcribe(settings, file, languageName, onStatus) {
  if (file.size > INLINE_LIMIT) {
    throw new Error('הקובץ גדול מ-14MB. יש לדחוס אותו ל-MP3 או לחלק אותו לחלקים.');
  }
  onStatus?.('מעלה ומתמלל...');
  const data = await fileToBase64(file);
  const hint = languageName ? ` The spoken language is ${languageName}.` : '';
  const res = await generate(
    settings,
    settings.textModel,
    {
      contents: [{
        role: 'user',
        parts: [
          { inline_data: { mime_type: mimeOf(file), data } },
          {
            text:
              `Transcribe this audio verbatim, in the original spoken language.${hint} ` +
              'Output only the transcript text with natural punctuation and paragraph breaks. ' +
              'No timestamps, no speaker labels, no notes or commentary.',
          },
        ],
      }],
      generationConfig: { temperature: 0.2 },
    },
    onStatus,
    TEXT_FALLBACKS
  );
  return textOf(res);
}

// שלב 2: תרגום
export async function translate(settings, text, targetLanguage, onStatus) {
  onStatus?.('מתרגם...');
  const res = await generate(
    settings,
    settings.textModel,
    {
      systemInstruction: {
        parts: [{
          text:
            `You are a professional translator. Translate the user's text into ${targetLanguage}. ` +
            'Keep the meaning, tone and paragraph breaks. The text will be read aloud, so it should sound natural when spoken. ' +
            'Return only the translated text, with no notes or explanations.',
        }],
      },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { temperature: 0.2 },
    },
    onStatus,
    TEXT_FALLBACKS
  );
  return textOf(res);
}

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

function base64ToInt16(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
}

// שלב 3: הקראה. מחזיר דגימות קול גולמיות (PCM) וקצב דגימה
export async function speak(settings, text, voice, style, onStatus) {
  const chunks = splitText(text, TTS_CHUNK_CHARS);
  if (!chunks.length) throw new Error('אין טקסט להקראה.');
  const pieces = [];
  let rate = 24000;
  for (let i = 0; i < chunks.length; i++) {
    onStatus?.(chunks.length > 1 ? `מייצר הקראה: חלק ${i + 1} מתוך ${chunks.length}...` : 'מייצר הקראה...');
    const instruction = style || 'Read the following text aloud clearly and naturally';
    const res = await generate(
      settings,
      settings.ttsModel,
      {
        contents: [{ role: 'user', parts: [{ text: `${instruction}:\n${chunks[i]}` }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        },
      },
      (s) => onStatus?.(s),
      TTS_FALLBACKS
    );
    const part = (firstCandidate(res).content?.parts || []).find((p) => p.inlineData || p.inline_data);
    const inline = part?.inlineData || part?.inline_data;
    if (!inline?.data) throw new Error('לא התקבל קול מ-Gemini. נסה שוב או בחר קול אחר.');
    const m = /rate=(\d+)/.exec(inline.mimeType || inline.mime_type || '');
    if (m) rate = Number(m[1]);
    pieces.push(base64ToInt16(inline.data));
  }
  const total = pieces.reduce((n, p) => n + p.length, 0);
  const samples = new Int16Array(total);
  let offset = 0;
  for (const p of pieces) {
    samples.set(p, offset);
    offset += p.length;
  }
  return { samples, rate };
}
