import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, VOICES, STYLES } from './options.js';
import { loadSettings, saveSettings, transcribe, translate, speak, INLINE_LIMIT } from './gemini.js';
import { pcmToMp3, downloadBlob } from './audio.js';
import Settings from './Settings.jsx';
import Progress, { estimatePhases, recordPhase } from './Progress.jsx';

const langOf = (code) => LANGUAGES.find((l) => l.code === code);
const AUDIO_EXT = /\.(mp3|mpeg|mpga|wav|ogg|flac|aac|m4a|aiff|webm|mp4)$/i;
const formatSize = (b) => `${(b / 1024 / 1024).toFixed(1)} MB`;
const PHASES = [
  { id: 'transcribe', label: 'מעלה ומתמלל' },
  { id: 'translate', label: 'מתרגם' },
  { id: 'speak', label: 'מקליט בקול החדש' },
];

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [showSettings, setShowSettings] = useState(() => !loadSettings().apiKey);
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [targetLang, setTargetLang] = useState('fr');
  const [sourceLang, setSourceLang] = useState('auto');
  const [voice, setVoice] = useState('Aoede');
  const [gender, setGender] = useState('all');
  const [style, setStyle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [translation, setTranslation] = useState('');
  const [result, setResult] = useState(null);
  const [phase, setPhase] = useState(null);
  const [done, setDone] = useState([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(null);
  const [duration, setDuration] = useState(null); // אורך ההקלטה בשניות
  const [runPhases, setRunPhases] = useState(PHASES);
  const [estimates, setEstimates] = useState({});
  const [phaseStart, setPhaseStart] = useState(0);
  const fileInput = useRef(null);
  const resultRef = useRef(null);
  const previewCache = useRef(new Map());

  const hasKey = Boolean(settings.apiKey);
  const busy = Boolean(phase) || Boolean(previewing);
  const target = langOf(targetLang);

  useEffect(() => () => fileUrl && URL.revokeObjectURL(fileUrl), [fileUrl]);

  const chooseFile = (f) => {
    if (!f) return;
    if (!AUDIO_EXT.test(f.name) && !f.type.startsWith('audio/')) {
      setError('זה לא קובץ קול. אפשר להעלות MP3, WAV, M4A, OGG או FLAC.');
      return;
    }
    if (f.size > INLINE_LIMIT) {
      setError('הקובץ גדול מ-14MB. דחסו אותו ל-MP3 או חלקו אותו לחלקים.');
      return;
    }
    setError('');
    setFile(f);
    const url = URL.createObjectURL(f);
    setFileUrl(url);
    // מודדים את אורך ההקלטה כדי להעריך זמנים. אם לא מצליחים, מעריכים לפי גודל הקובץ
    setDuration(f.size / 16000);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => Number.isFinite(probe.duration) && setDuration(probe.duration);
    probe.src = url;
    setTranscript('');
    setTranslation('');
    setResult(null);
    setDone([]);
  };

  const step = async (id, fn, est) => {
    const started = Date.now();
    setPhaseStart(started);
    setPhase(id);
    const out = await fn();
    recordPhase(id, est[id], (Date.now() - started) / 1000);
    setDone((d) => [...d, id]);
    return out;
  };

  const startRun = (phases) => {
    const est = estimatePhases(duration, phases.map((p) => p.id));
    setRunPhases(phases);
    setEstimates(est);
    setDone([]);
    return est;
  };

  const makeAudio = async (text) => {
    const { samples, rate } = await speak(settings, text, voice, style, setStatus);
    const blob = await pcmToMp3(samples, rate, (p) => setStatus(`שומר כקובץ MP3: ${p}%`));
    setResult({ blob, url: URL.createObjectURL(blob), voice, lang: targetLang });
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  };

  const finish = () => {
    setPhase(null);
    setStatus('');
  };

  const convert = async () => {
    if (!hasKey) return setShowSettings(true);
    setError('');
    setResult(null);
    const est = startRun(PHASES);
    try {
      const original = await step('transcribe', async () => {
        const t = await transcribe(settings, file, langOf(sourceLang)?.en, setStatus);
        if (!t) throw new Error('לא נמצא דיבור בהקלטה. בדקו שהקובץ תקין ונסו שוב.');
        setTranscript(t);
        return t;
      }, est);
      const text = await step('translate', async () => {
        const t = await translate(settings, original, target.en, setStatus);
        setTranslation(t);
        return t;
      }, est);
      await step('speak', () => makeAudio(text), est);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      finish();
    }
  };

  const readAgain = async () => {
    setError('');
    const est = startRun(PHASES.filter((p) => p.id === 'speak'));
    try {
      await step('speak', () => makeAudio(translation), est);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      finish();
    }
  };

  const preview = async (id) => {
    if (!hasKey) return setShowSettings(true);
    const key = `${id}|${targetLang}|${style}`;
    setError('');
    try {
      let url = previewCache.current.get(key);
      if (!url) {
        setPreviewing(id);
        const { samples, rate } = await speak(settings, target.sample, id, style, () => {});
        url = URL.createObjectURL(await pcmToMp3(samples, rate));
        previewCache.current.set(key, url);
      }
      new Audio(url).play();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setPreviewing(null);
    }
  };

  const baseName = file ? file.name.replace(/\.[^.]+$/, '') : 'recording';
  const resultName = result ? `${baseName}_${langOf(result.lang).en}_${result.voice}.mp3` : '';
  const shownVoices = VOICES.filter((v) => gender === 'all' || v.gender === gender);

  return (
    <div className="page">
      <header className="topbar">
        <span className="brand">מקריא קולי</span>
        <button className="quiet" onClick={() => setShowSettings(true)}>
          {hasKey ? 'הגדרות' : 'הזנת מפתח Gemini'}
        </button>
      </header>

      <div className="intro">
        <h1>תרגום הקלטה לשפה אחרת</h1>
        <p>מעלים קובץ קול, בוחרים שפה וקריין, ומקבלים קובץ קול חדש בשפה שבחרתם.</p>
      </div>

      <ol className="steps">
        {/* שלב 1 */}
        <li className="step">
          <h2>העלו את קובץ הקול</h2>
          <button
            className={`drop ${dragging ? 'over' : ''} ${file ? 'has-file' : ''}`}
            onClick={() => fileInput.current.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); chooseFile(e.dataTransfer.files?.[0]); }}
          >
            {file ? (
              <>
                <span className="drop-main">{file.name}</span>
                <span className="drop-sub">{formatSize(file.size)} · לחצו כדי להחליף קובץ</span>
              </>
            ) : (
              <>
                <span className="drop-icon" aria-hidden="true">⬆</span>
                <span className="drop-main">לחצו לבחירת קובץ, או גררו אותו לכאן</span>
                <span className="drop-sub">MP3, WAV, M4A, OGG, FLAC · עד 14MB</span>
              </>
            )}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm"
            hidden
            onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }}
          />
          {fileUrl && <audio className="original" controls src={fileUrl} />}
        </li>

        {/* שלב 2 */}
        <li className="step">
          <h2>לאיזו שפה לתרגם?</h2>
          <select className="big-select" value={targetLang} onChange={(e) => setTargetLang(e.target.value)} aria-label="שפת היעד">
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <p className="note">את השפה של ההקלטה המקורית מזהים אוטומטית.</p>
        </li>

        {/* שלב 3 */}
        <li className="step">
          <div className="step-head">
            <h2>מי יקריא?</h2>
            <div className="segmented" role="radiogroup" aria-label="סינון קריינים">
              {[['all', 'כולם'], ['f', 'קריינית'], ['m', 'קריין']].map(([id, label]) => (
                <button key={id} role="radio" aria-checked={gender === id} className={gender === id ? 'on' : ''} onClick={() => setGender(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="note">בחרו קול. לחצו ▶ כדי לשמוע איך הוא נשמע ב{target.name}.</p>
          <ul className="voice-list">
            {shownVoices.map((v) => (
              <li key={v.id} className={v.id === voice ? 'chosen' : ''}>
                <button className="voice-pick" onClick={() => setVoice(v.id)} aria-pressed={v.id === voice}>
                  <span className="voice-name">{v.id}</span>
                  <span className="voice-desc">{v.gender === 'f' ? 'קריינית' : 'קריין'}, {v.desc}</span>
                </button>
                <button
                  className="play"
                  onClick={() => preview(v.id)}
                  disabled={busy}
                  aria-label={`השמעת דוגמה של ${v.id} ב${target.name}`}
                >
                  {previewing === v.id ? '…' : '▶'}
                </button>
              </li>
            ))}
          </ul>
        </li>
      </ol>

      {/* כפתור ההמרה */}
      <section className="convert">
        <button className="go" onClick={convert} disabled={!file || busy}>
          {phase ? 'עובד על זה...' : `צרו קובץ קול ב${target.name}`}
        </button>
        {!file && <p className="note">קודם צריך להעלות קובץ קול (שלב 1).</p>}
        {(phase || done.length > 0) && (
          <Progress
            phases={runPhases}
            estimates={estimates}
            current={phase}
            done={done}
            phaseStart={phaseStart}
            status={/חלק|מכסה|ממשיך|עמוס|MP3/.test(status) ? status : ''}
          />
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {/* התוצאה */}
      {result && (
        <section className="result" ref={resultRef}>
          <h2>הקובץ החדש מוכן, ב{langOf(result.lang).name} ובקול של {result.voice}</h2>
          <audio controls autoPlay src={result.url} />
          <button className="download" onClick={() => downloadBlob(result.blob, resultName)}>הורדת קובץ הקול (MP3)</button>
        </section>
      )}

      {/* אפשרויות נוספות */}
      <details className="more">
        <summary>אפשרויות נוספות</summary>
        <div className="more-body">
          <label className="field">
            <span>שפת ההקלטה המקורית</span>
            <select value={sourceLang} onChange={(e) => setSourceLang(e.target.value)}>
              <option value="auto">זיהוי אוטומטי</option>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </label>
          <div className="field">
            <span>סגנון הקראה</span>
            <div className="chips">
              {STYLES.map((s) => (
                <button key={s.label} className={style === s.id ? 'on' : ''} aria-pressed={style === s.id} onClick={() => setStyle(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          {(transcript || translation) && (
            <>
              <div className="text-cols">
                <label>
                  <span>מה נאמר בהקלטה</span>
                  <textarea dir="auto" value={transcript} readOnly />
                </label>
                <label>
                  <span>התרגום (אפשר לתקן)</span>
                  <textarea dir="auto" value={translation} onChange={(e) => setTranslation(e.target.value)} />
                </label>
              </div>
              <button className="secondary" onClick={readAgain} disabled={busy || !translation.trim()}>
                הקלטה מחדש של התרגום המתוקן
              </button>
            </>
          )}
        </div>
      </details>

      <footer>הקבצים לא נשמרים באתר. הם נשלחים רק ל-Google Gemini, דרך המפתח שלכם.</footer>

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
