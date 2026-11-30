import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, VOICES, STYLES } from './options.js';
import { loadSettings, saveSettings, transcribe, translate, speak, INLINE_LIMIT } from './gemini.js';
import { pcmToMp3, downloadBlob } from './audio.js';
import Settings from './Settings.jsx';

const langOf = (code) => LANGUAGES.find((l) => l.code === code);
const AUDIO_EXT = /\.(mp3|mpeg|mpga|wav|ogg|flac|aac|m4a|aiff|webm|mp4)$/i;
const PHASES = [
  { id: 'transcribe', label: 'תמלול' },
  { id: 'translate', label: 'תרגום' },
  { id: 'speak', label: 'הקראה' },
];

// מילה מודגשת במשפט, שמאחוריה רשימת בחירה אמיתית (נגישה למקלדת)
function Blank({ value, onChange, options, label }) {
  const current = options.find((o) => o.value === value);
  return (
    <span className="blank">
      <span className="blank-text" aria-hidden="true">{current?.label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </span>
  );
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [showSettings, setShowSettings] = useState(() => !loadSettings().apiKey);
  const [file, setFile] = useState(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('fr');
  const [voice, setVoice] = useState('Aoede');
  const [gender, setGender] = useState('all');
  const [style, setStyle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [translation, setTranslation] = useState('');
  const [result, setResult] = useState(null);
  const [phase, setPhase] = useState(null); // השלב שרץ עכשיו
  const [done, setDone] = useState([]); // שלבים שהסתיימו
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(null);
  const fileInput = useRef(null);
  const player = useRef(null);
  const previewCache = useRef(new Map());
  const narratorsRef = useRef(null);

  const hasKey = Boolean(settings.apiKey);
  const noTranslate = targetLang === 'same';
  const busy = Boolean(phase) || Boolean(previewing);
  const voiceInfo = VOICES.find((v) => v.id === voice);
  const readLang = noTranslate ? (sourceLang === 'auto' ? null : sourceLang) : targetLang;

  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);

  const chooseFile = (f) => {
    if (!f) return;
    if (!AUDIO_EXT.test(f.name) && !f.type.startsWith('audio/')) {
      setError('זה לא קובץ קול. אפשר לבחור MP3, WAV, M4A, OGG או FLAC.');
      return;
    }
    if (f.size > INLINE_LIMIT) {
      setError('הקובץ גדול מ-14MB. דחסו אותו ל-MP3 או חלקו אותו לחלקים.');
      return;
    }
    setError('');
    setFile(f);
    setPasteMode(false);
    setTranscript('');
    setTranslation('');
    setResult(null);
    setDone([]);
  };

  const step = async (id, fn) => {
    setPhase(id);
    const out = await fn();
    setDone((d) => [...new Set([...d, id])]);
    return out;
  };

  const produceAudio = async (text) => {
    const { samples, rate } = await speak(settings, text, voice, style, setStatus);
    const blob = await pcmToMp3(samples, rate, (p) => setStatus(`שומר כקובץ MP3: ${p}%`));
    setResult({ blob, url: URL.createObjectURL(blob), voice, lang: targetLang });
  };

  const create = async () => {
    if (!hasKey) return setShowSettings(true);
    setError('');
    setResult(null);
    setDone([]);
    try {
      let original = transcript;
      if (!pasteMode) {
        original = await step('transcribe', async () => {
          const t = await transcribe(settings, file, langOf(sourceLang)?.en, setStatus);
          if (!t) throw new Error('לא נמצא דיבור בהקלטה. בדקו שהקובץ תקין ונסו שוב.');
          setTranscript(t);
          return t;
        });
      }
      const text = await step('translate', async () => {
        if (noTranslate) {
          setTranslation(original);
          return original;
        }
        const t = await translate(settings, original, langOf(targetLang).en, setStatus);
        setTranslation(t);
        return t;
      });
      await step('speak', () => produceAudio(text));
      setTimeout(() => player.current?.play().catch(() => {}), 100);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setPhase(null);
      setStatus('');
    }
  };

  const readAgain = async () => {
    setError('');
    try {
      await step('speak', () => produceAudio(translation));
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setPhase(null);
      setStatus('');
    }
  };

  const preview = async (id) => {
    if (!hasKey) return setShowSettings(true);
    const code = readLang || 'he';
    const key = `${id}|${code}|${style}`;
    setError('');
    try {
      let url = previewCache.current.get(key);
      if (!url) {
        setPreviewing(id);
        const { samples, rate } = await speak(settings, langOf(code).sample, id, style, () => {});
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

  const canCreate = hasKey && !busy && (pasteMode ? transcript.trim() : file);
  const targetName = noTranslate ? '' : langOf(targetLang).name;
  const baseName = file ? file.name.replace(/\.[^.]+$/, '') : 'הקראה';
  const resultName = result ? `${baseName}_${result.lang === 'same' ? 'מקור' : langOf(result.lang).en}_${result.voice}.mp3` : '';
  const shownVoices = VOICES.filter((v) => gender === 'all' || v.gender === gender);

  const sourceOptions = [
    { value: 'auto', label: 'בכל שפה' },
    ...LANGUAGES.map((l) => ({ value: l.code, label: `ב${l.name}` })),
  ];
  const targetOptions = [
    ...LANGUAGES.map((l) => ({ value: l.code, label: `ב${l.name}` })),
    { value: 'same', label: 'באותה שפה' },
  ];
  const voiceOptions = VOICES.map((v) => ({ value: v.id, label: v.id }));

  return (
    <div className="page">
      <header className="topbar">
        <span className="brand">מקריא קולי</span>
        <button className="quiet" onClick={() => setShowSettings(true)}>
          {hasKey ? 'הגדרות' : 'הזנת מפתח Gemini'}
        </button>
      </header>

      <main>
        {/* המשפט המרכזי: כל מילה מודגשת היא בחירה */}
        <section className="composer">
          <p className="sentence">
            קחו את{' '}
            {pasteMode ? (
              <button className="blank as-button" onClick={() => setPasteMode(false)}>הטקסט שהדבקתם</button>
            ) : (
              <button
                className={`blank as-button ${dragging ? 'over' : ''}`}
                onClick={() => fileInput.current.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); chooseFile(e.dataTransfer.files?.[0]); }}
              >
                {file ? file.name : 'ההקלטה'}
              </button>
            )}{' '}
            <Blank label="שפת המקור" value={sourceLang} onChange={setSourceLang} options={sourceOptions} />,
            <br />
            ותנו ל<Blank label="קריין" value={voice} onChange={setVoice} options={voiceOptions} />{' '}
            להקריא אותה{' '}
            <Blank label="שפת ההקראה" value={targetLang} onChange={setTargetLang} options={targetOptions} />.
          </p>

          <input
            ref={fileInput}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm"
            hidden
            onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }}
          />

          {!file && !pasteMode && (
            <p className="hint">
              כל מילה צהובה ניתנת לשינוי. לחצו על "ההקלטה" כדי לבחור קובץ, או גררו אותו לשם. אין הקלטה?{' '}
              <button className="link" onClick={() => setPasteMode(true)}>הדביקו טקסט במקום</button>
            </p>
          )}
          {pasteMode && (
            <textarea
              className="paste"
              dir="auto"
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="הדביקו כאן את הטקסט שתרצו להקריא"
            />
          )}

          <div className="actions">
            <button className="go" onClick={create} disabled={!canCreate}>
              {phase ? 'עובד על זה...' : noTranslate ? 'צרו הקראה' : `צרו הקראה ב${targetName}`}
            </button>
            {(phase || done.length > 0) && (
              <ol className="progress" aria-live="polite">
                {PHASES.filter((p) => !(pasteMode && p.id === 'transcribe')).map((p) => (
                  <li key={p.id} className={done.includes(p.id) ? 'done' : phase === p.id ? 'now' : ''}>
                    {p.label}
                  </li>
                ))}
              </ol>
            )}
          </div>
          {status && <p className="status">{status}</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </section>

        {/* התוצאה */}
        {result && (
          <section className="result">
            <h2>ההקראה מוכנה</h2>
            <audio ref={player} controls src={result.url} />
            <div className="result-actions">
              <button className="go small" onClick={() => downloadBlob(result.blob, resultName)}>הורדת MP3</button>
              <span className="filename" dir="auto">{resultName}</span>
            </div>
          </section>
        )}

        {/* בחירת קריין */}
        <section className="narrators" ref={narratorsRef}>
          <div className="section-head">
            <h2>מי יקריא?</h2>
            <div className="segmented" role="radiogroup" aria-label="סינון קריינים">
              {[['all', 'כולם'], ['f', 'קריינית'], ['m', 'קריין']].map(([id, label]) => (
                <button key={id} role="radio" aria-checked={gender === id} className={gender === id ? 'on' : ''} onClick={() => setGender(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="hint">
            כל הקולות יודעים לקרוא בכל השפות. לחצו ▶ כדי לשמוע איך הקול נשמע
            {readLang ? ` ב${langOf(readLang).name}` : ''}.
          </p>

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
                  disabled={Boolean(previewing) || Boolean(phase)}
                  aria-label={`השמעת דוגמה של ${v.id}`}
                >
                  {previewing === v.id ? '…' : '▶'}
                </button>
              </li>
            ))}
          </ul>

          <div className="section-head style-head">
            <h2>איך להקריא?</h2>
          </div>
          <div className="chips">
            {STYLES.map((s) => (
              <button key={s.label} className={style === s.id ? 'on' : ''} aria-pressed={style === s.id} onClick={() => setStyle(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        </section>

        {/* עריכת טקסטים */}
        {(transcript || translation) && !pasteMode && (
          <details className="texts">
            <summary>רוצים לתקן משהו בטקסט ולהקריא שוב?</summary>
            <div className="text-cols">
              <label>
                <span>מה נאמר בהקלטה</span>
                <textarea dir="auto" value={transcript} onChange={(e) => setTranscript(e.target.value)} />
              </label>
              <label>
                <span>מה יוקרא{targetName ? ` (${targetName})` : ''}</span>
                <textarea dir="auto" value={translation} onChange={(e) => setTranslation(e.target.value)} />
              </label>
            </div>
            <button className="go small" onClick={readAgain} disabled={busy || !translation.trim()}>
              הקראה מחדש בקול של {voiceInfo?.id}
            </button>
          </details>
        )}
      </main>

      <footer>ההקלטות לא נשמרות באתר. הן נשלחות רק ל-Google Gemini, דרך המפתח שלכם.</footer>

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
