import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, VOICES, STYLES } from './options.js';
import { loadSettings, saveSettings, transcribe, translate, speak, mimeOf, INLINE_LIMIT } from './gemini.js';
import { pcmToMp3, downloadBlob } from './audio.js';
import Settings from './Settings.jsx';

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const langOf = (code) => LANGUAGES.find((l) => l.code === code);
const AUDIO_EXT = /\.(mp3|mpeg|mpga|wav|ogg|flac|aac|m4a|aiff|webm|mp4)$/i;

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [showSettings, setShowSettings] = useState(() => !loadSettings().apiKey);
  const [file, setFile] = useState(null);
  const [originalUrl, setOriginalUrl] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('he');
  const [voice, setVoice] = useState('Kore');
  const [style, setStyle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [translation, setTranslation] = useState('');
  const [result, setResult] = useState(null); // { blob, url }
  const [busy, setBusy] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const sampleAudio = useRef(null);
  const fileInput = useRef(null);

  const hasKey = Boolean(settings.apiKey);
  const noTranslate = targetLang === 'same';
  const isBusy = Boolean(busy);

  useEffect(() => () => {
    if (originalUrl) URL.revokeObjectURL(originalUrl);
  }, [originalUrl]);

  const run = (name, fn) => async () => {
    setError('');
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setBusy(null);
      setStatus('');
    }
  };

  const chooseFile = (f) => {
    if (!f) return;
    if (!AUDIO_EXT.test(f.name) && !f.type.startsWith('audio/')) {
      setError('זה לא נראה כמו קובץ קול. אפשר לבחור MP3, WAV, M4A, OGG, FLAC ועוד.');
      return;
    }
    setError('');
    setFile(f);
    setTranscript('');
    setTranslation('');
    setResult(null);
    setOriginalUrl(URL.createObjectURL(f));
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    chooseFile(e.dataTransfer.files?.[0]);
  };

  const doTranscribe = async () => {
    const text = await transcribe(settings, file, langOf(sourceLang)?.en, setStatus);
    if (!text) throw new Error('לא זוהה דיבור בקובץ.');
    setTranscript(text);
    return text;
  };

  const doTranslate = async (text) => {
    if (noTranslate) {
      setTranslation(text);
      return text;
    }
    const t = await translate(settings, text, langOf(targetLang).en, setStatus);
    setTranslation(t);
    return t;
  };

  const doSpeak = async (text) => {
    const { samples, rate } = await speak(settings, text, voice, style, setStatus);
    const blob = await pcmToMp3(samples, rate, (p) => setStatus(`יוצר קובץ MP3... ${p}%`));
    if (result) URL.revokeObjectURL(result.url);
    setResult({ blob, url: URL.createObjectURL(blob) });
  };

  const runAll = run('all', async () => {
    const t = await doTranscribe();
    const tr = await doTranslate(t);
    await doSpeak(tr);
  });

  const playSample = run('sample', async () => {
    const code = noTranslate ? sourceLang : targetLang;
    const text = (langOf(code) || LANGUAGES[0]).sample;
    const { samples, rate } = await speak(settings, text, voice, style, setStatus);
    const blob = await pcmToMp3(samples, rate);
    sampleAudio.current.src = URL.createObjectURL(blob);
    sampleAudio.current.play();
  });

  const baseName = file ? file.name.replace(/\.[^.]+$/, '') : 'reading';
  const outName = `${baseName}_${noTranslate ? 'orig' : targetLang}_${voice}`;
  const saveText = (text, suffix) => () =>
    downloadBlob(new Blob(['﻿' + text], { type: 'text/plain;charset=utf-8' }), `${baseName}_${suffix}.txt`);

  const females = VOICES.filter((v) => v.gender === 'f');
  const males = VOICES.filter((v) => v.gender === 'm');
  const targetInfo = langOf(targetLang);

  return (
    <div className="app">
      <header>
        <div>
          <h1>🎙️ מקריא קולי</h1>
          <p className="subtitle">קובץ קול ← תמלול ← תרגום ← הקראה בקול חדש · חינם, ישירות בדפדפן</p>
        </div>
        <button className="ghost" onClick={() => setShowSettings(true)}>⚙️ הגדרות</button>
      </header>

      {!hasKey && (
        <div className="alert warn">
          כדי להתחיל, צריך מפתח Gemini חינמי.{' '}
          <button className="link" onClick={() => setShowSettings(true)}>להגדרת המפתח</button>
        </div>
      )}
      {error && <div className="alert error">{error}</div>}

      {/* שלב 1: קובץ */}
      <section className="card">
        <h2><span className="num">1</span> בחירת קובץ קול</h2>
        <div
          className={`dropzone ${dragging ? 'over' : ''}`}
          onClick={() => fileInput.current.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          {file ? (
            <span>🎵 <b>{file.name}</b> · {formatSize(file.size)} · <u>להחלפה</u></span>
          ) : (
            <span>📂 גררו לכאן קובץ קול, או לחצו לבחירה<br /><small>MP3, WAV, M4A, OGG, FLAC · עד 14MB</small></span>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm"
            hidden
            onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }}
          />
        </div>
        {file && file.size > INLINE_LIMIT && (
          <div className="alert warn">הקובץ גדול מ-14MB. יש לדחוס אותו ל-MP3 או לחלק אותו לחלקים.</div>
        )}
        {originalUrl && <audio controls src={originalUrl} />}
      </section>

      {/* שלב 2: שפה וקול */}
      <section className="card">
        <h2><span className="num">2</span> שפה וקול</h2>
        <div className="grid">
          <label className="field">
            <span>שפת הקובץ המקורי</span>
            <select value={sourceLang} onChange={(e) => setSourceLang(e.target.value)}>
              <option value="auto">זיהוי אוטומטי</option>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>שפת ההקראה</span>
            <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)}>
              <option value="same">ללא תרגום (אותה שפה)</option>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>קול הקריין</span>
            <select value={voice} onChange={(e) => setVoice(e.target.value)}>
              <optgroup label="קולות נשיים">
                {females.map((v) => <option key={v.id} value={v.id}>{v.id}: {v.desc}</option>)}
              </optgroup>
              <optgroup label="קולות גבריים">
                {males.map((v) => <option key={v.id} value={v.id}>{v.id}: {v.desc}</option>)}
              </optgroup>
            </select>
          </label>
          <label className="field">
            <span>סגנון הקראה</span>
            <select value={style} onChange={(e) => setStyle(e.target.value)}>
              {STYLES.map((s) => <option key={s.label} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <button className="ghost" onClick={playSample} disabled={isBusy || !hasKey}>
            {busy === 'sample' ? '⏳ טוען דוגמה...' : '🔊 השמעת דוגמת קול'}
          </button>
          <audio ref={sampleAudio} hidden />
        </div>
      </section>

      {/* שלב 3: המרה */}
      <section className="card">
        <h2><span className="num">3</span> המרה</h2>
        <div className="row">
          <button className="primary big" onClick={runAll} disabled={!file || isBusy || !hasKey}>✨ בצע הכל</button>
          <span className="or">או שלב אחר שלב:</span>
          <button onClick={run('transcribe', doTranscribe)} disabled={!file || isBusy || !hasKey}>תמלול</button>
          <button onClick={run('translate', () => doTranslate(transcript))} disabled={!transcript || isBusy}>
            {noTranslate ? 'העתק לטקסט ההקראה' : 'תרגום'}
          </button>
          <button onClick={run('speak', () => doSpeak(translation))} disabled={!translation.trim() || isBusy || !hasKey}>
            הקראה
          </button>
        </div>
        {isBusy && status && <div className="status"><span className="spinner" /> {status}</div>}

        <div className="texts">
          <label className="field">
            <span>
              תמלול מקורי (אפשר לערוך)
              {transcript && <button className="link" onClick={saveText(transcript, 'transcript')}>הורדה כ-TXT</button>}
            </span>
            <textarea value={transcript} dir="auto" onChange={(e) => setTranscript(e.target.value)} placeholder="כאן יופיע התמלול..." />
          </label>
          <label className="field">
            <span>
              טקסט להקראה{!noTranslate && targetInfo ? ` (${targetInfo.name})` : ''} (אפשר לערוך)
              {translation && <button className="link" onClick={saveText(translation, noTranslate ? 'text' : targetLang)}>הורדה כ-TXT</button>}
            </span>
            <textarea
              value={translation}
              dir="auto"
              onChange={(e) => setTranslation(e.target.value)}
              placeholder="כאן יופיע הטקסט להקראה. אפשר גם להקליד או להדביק טקסט ישירות, בלי קובץ קול."
            />
          </label>
        </div>
      </section>

      {/* שלב 4: תוצאה */}
      {result && (
        <section className="card result">
          <h2><span className="num">4</span> קובץ ההקראה מוכן</h2>
          <audio controls src={result.url} />
          <div className="row">
            <button className="primary" onClick={() => downloadBlob(result.blob, `${outName}.mp3`)}>💾 הורדה כ-MP3</button>
          </div>
        </section>
      )}

      <footer>הקבצים לא נשמרים באתר. הכול מתבצע בדפדפן שלכם מול Google Gemini.</footer>

      {showSettings && (
        <Settings
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSave={(s) => { saveSettings(s); setSettings(s); setShowSettings(false); }}
        />
      )}
    </div>
  );
}
