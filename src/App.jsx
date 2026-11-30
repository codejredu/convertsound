import { useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGES, RATES, PITCHES, voiceLabel } from './options.js';
import Settings from './Settings.jsx';

// מנקה את הקידומת הטכנית שמוסיף Electron להודעות שגיאה
const cleanError = (e) =>
  String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

const base64ToUrl = (b64, type = 'audio/mpeg') => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type }));
};

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const langOf = (code) => LANGUAGES.find((l) => l.code === code);

export default function App() {
  const [file, setFile] = useState(null);
  const [originalUrl, setOriginalUrl] = useState(null);
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('he');
  const [allVoices, setAllVoices] = useState([]);
  const [voice, setVoice] = useState('he-IL-HilaNeural');
  const [rate, setRate] = useState('+0%');
  const [pitch, setPitch] = useState('+0%');
  const [transcript, setTranscript] = useState('');
  const [translation, setTranslation] = useState('');
  const [audioUrl, setAudioUrl] = useState(null);
  const [busy, setBusy] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [hasKey, setHasKey] = useState(true);
  const sampleAudio = useRef(null);

  useEffect(() => {
    window.api.getSettings().then((s) => {
      setHasKey(s.hasKey);
      if (!s.hasKey) setShowSettings(true);
    });
    window.api.getVoices().then(setAllVoices).catch(() => {});
    return window.api.onProgress(setStatus);
  }, []);

  const noTranslate = targetLang === 'same';
  const voiceLang = noTranslate ? sourceLang : targetLang; // באיזו שפה תהיה ההקראה

  // קולות לשפה הנבחרת, וקולות רב-לשוניים שיכולים לקרוא כל שפה
  const { langVoices, multiVoices } = useMemo(() => {
    const sorted = [...allVoices].sort((a, b) => a.id.localeCompare(b.id));
    const multi = sorted.filter((v) => v.id.includes('Multilingual'));
    const forLang = voiceLang === 'auto'
      ? sorted.filter((v) => LANGUAGES.some((l) => v.locale.startsWith(l.code + '-')))
      : sorted.filter((v) => v.locale.startsWith(voiceLang + '-') && !v.id.includes('Multilingual'));
    return { langVoices: forLang, multiVoices: multi };
  }, [allVoices, voiceLang]);

  // כשמחליפים שפה, בוחרים אוטומטית את הקול הראשון שמתאים לה
  useEffect(() => {
    const available = [...langVoices, ...multiVoices];
    if (available.length && !available.some((v) => v.id === voice)) setVoice(langVoices[0]?.id || available[0].id);
  }, [langVoices, multiVoices]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (name, fn) => async () => {
    setError('');
    setNotice('');
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      setError(cleanError(e));
    } finally {
      setBusy(null);
      setStatus('');
    }
  };

  const pickFile = run('file', async () => {
    const f = await window.api.openFile();
    if (!f) return;
    setFile(f);
    setTranscript('');
    setTranslation('');
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    setOriginalUrl(null);
    if (f.size < 60 * 1024 * 1024) {
      setOriginalUrl(base64ToUrl(await window.api.readFile(f.path), 'audio/*'));
    }
  });

  const doTranscribe = async () => {
    const text = await window.api.transcribe({ filePath: file.path, languageName: langOf(sourceLang)?.en });
    if (!text.trim()) throw new Error('לא זוהה דיבור בקובץ.');
    setTranscript(text);
    return text;
  };

  const doTranslate = async (text) => {
    if (noTranslate) {
      setTranslation(text);
      return text;
    }
    const t = await window.api.translate({ text, targetLanguage: langOf(targetLang).en });
    setTranslation(t);
    return t;
  };

  const doSpeak = async (text) => {
    const b64 = await window.api.speak({ text, voice, rate, pitch });
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(base64ToUrl(b64));
  };

  const runAll = run('all', async () => {
    const t = await doTranscribe();
    const tr = await doTranslate(t);
    await doSpeak(tr);
  });

  const playSample = run('sample', async () => {
    const code = voiceLang !== 'auto' ? voiceLang : voice.split('-')[0];
    const text = (langOf(code) || LANGUAGES[0]).sample;
    const b64 = await window.api.speak({ text, voice, rate, pitch, keep: false });
    sampleAudio.current.src = base64ToUrl(b64);
    sampleAudio.current.play();
  });

  const baseName = file ? file.name.replace(/\.[^.]+$/, '') : 'reading';
  const voiceShort = voice.split('-')[2]?.replace('Neural', '') || 'voice';
  const outName = `${baseName}_${noTranslate ? 'orig' : targetLang}_${voiceShort}`;

  const saveAudio = run('save', async () => {
    const p = await window.api.saveAudio(`${outName}.mp3`);
    if (p) setNotice(`נשמר: ${p}`);
  });

  const saveText = (text, suffix) =>
    run('save', async () => {
      const p = await window.api.saveText({ text, defaultName: `${baseName}_${suffix}.txt` });
      if (p) setNotice(`נשמר: ${p}`);
    });

  const isBusy = Boolean(busy);
  const targetInfo = langOf(targetLang);

  return (
    <div className="app">
      <header>
        <div>
          <h1>🎙️ מקריא קולי</h1>
          <p className="subtitle">קובץ קול ← תמלול ← תרגום ← הקראה בקול חדש · חינם</p>
        </div>
        <button className="ghost" onClick={() => setShowSettings(true)}>⚙️ הגדרות</button>
      </header>

      {!hasKey && <div className="alert warn">כדי לתמלל ולתרגם, יש להזין מפתח Gemini חינמי במסך ההגדרות.</div>}
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert ok">{notice}</div>}

      {/* שלב 1: קובץ */}
      <section className="card">
        <h2><span className="num">1</span> בחירת קובץ קול</h2>
        <div className="row">
          <button className="primary" onClick={pickFile} disabled={isBusy}>📂 ייבוא קובץ...</button>
          {file && <span className="file-name">{file.name} · {formatSize(file.size)}</span>}
        </div>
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
              <optgroup label={voiceLang === 'auto' ? 'כל הקולות' : `קולות ב${langOf(voiceLang)?.name || ''}`}>
                {langVoices.map((v) => (
                  <option key={v.id} value={v.id}>{voiceLang === 'auto' ? `${v.locale} · ` : ''}{voiceLabel(v)}</option>
                ))}
              </optgroup>
              {multiVoices.length > 0 && (
                <optgroup label="קולות רב-לשוניים (קוראים כל שפה)">
                  {multiVoices.map((v) => <option key={v.id} value={v.id}>{voiceLabel(v)}</option>)}
                </optgroup>
              )}
            </select>
          </label>
          <label className="field">
            <span>מהירות</span>
            <select value={rate} onChange={(e) => setRate(e.target.value)}>
              {RATES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>גובה הקול</span>
            <select value={pitch} onChange={(e) => setPitch(e.target.value)}>
              {PITCHES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <button className="ghost" onClick={playSample} disabled={isBusy || !voice}>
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
          <button onClick={run('speak', () => doSpeak(translation))} disabled={!translation || isBusy}>הקראה</button>
        </div>
        {isBusy && status && <div className="status"><span className="spinner" /> {status}</div>}

        <div className="texts">
          <label className="field">
            <span>
              תמלול מקורי (אפשר לערוך)
              {transcript && <button className="link" onClick={saveText(transcript, 'transcript')}>שמירה כ-TXT</button>}
            </span>
            <textarea value={transcript} dir="auto" onChange={(e) => setTranscript(e.target.value)} placeholder="כאן יופיע התמלול..." />
          </label>
          <label className="field">
            <span>
              טקסט להקראה{!noTranslate && targetInfo ? ` (${targetInfo.name})` : ''} (אפשר לערוך)
              {translation && <button className="link" onClick={saveText(translation, noTranslate ? 'text' : targetLang)}>שמירה כ-TXT</button>}
            </span>
            <textarea
              value={translation}
              dir="auto"
              onChange={(e) => setTranslation(e.target.value)}
              placeholder="כאן יופיע הטקסט להקראה. אפשר גם להקליד או להדביק טקסט ישירות."
            />
          </label>
        </div>
      </section>

      {/* שלב 4: תוצאה */}
      {audioUrl && (
        <section className="card result">
          <h2><span className="num">4</span> קובץ ההקראה מוכן</h2>
          <audio controls src={audioUrl} />
          <div className="row">
            <button className="primary" onClick={saveAudio} disabled={isBusy}>💾 שמירה כ-MP3</button>
          </div>
        </section>
      )}

      {showSettings && (
        <Settings
          onClose={() => setShowSettings(false)}
          onSaved={(k) => { setHasKey(k); setShowSettings(false); }}
        />
      )}
    </div>
  );
}
