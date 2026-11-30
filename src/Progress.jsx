import { useEffect, useState } from 'react';

// הערכת זמנים לפי אורך ההקלטה, ו"למידה" מהריצות הקודמות במחשב הזה
const CALIB_KEY = 'voice-reader-speed';

function loadCalib() {
  try {
    return JSON.parse(localStorage.getItem(CALIB_KEY) || '{}');
  } catch {
    return {};
  }
}

// כמה שניות צפוי לקחת כל שלב, להקלטה באורך durationSec
export function estimatePhases(durationSec, phaseIds) {
  const d = Math.max(durationSec || 60, 5);
  const base = {
    transcribe: 5 + d * 0.15,
    translate: 4 + d * 0.08,
    speak: 6 + d * 0.7,
  };
  const calib = loadCalib();
  return Object.fromEntries(phaseIds.map((id) => [id, base[id] * (calib[id] || 1)]));
}

// אחרי כל שלב: שומרים כמה מהר הוא היה ביחס להערכה, כדי לדייק בפעם הבאה
export function recordPhase(id, estimatedSec, actualSec) {
  if (!estimatedSec || actualSec < 1) return;
  const calib = loadCalib();
  const ratio = Math.min(Math.max((actualSec / estimatedSec) * (calib[id] || 1), 0.2), 5);
  calib[id] = calib[id] ? calib[id] * 0.6 + ratio * 0.4 : ratio;
  try {
    localStorage.setItem(CALIB_KEY, JSON.stringify(calib));
  } catch {}
}

function formatLeft(sec) {
  if (sec <= 3) return 'עוד רגע...';
  if (sec < 60) return `נותרו כ-${Math.max(5, Math.round(sec / 5) * 5)} שניות`;
  const min = Math.round(sec / 30) / 2;
  return min === 1 ? 'נותרה כדקה' : `נותרו כ-${String(min).replace('.5', '½')} דקות`;
}

export default function Progress({ phases, estimates, current, done, phaseStart, status }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!current) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [current]);

  const total = phases.reduce((s, p) => s + (estimates[p.id] || 0), 0) || 1;
  const finishedSec = phases.filter((p) => done.includes(p.id)).reduce((s, p) => s + estimates[p.id], 0);
  const est = current ? estimates[current] : 0;
  const elapsed = current ? (now - phaseStart) / 1000 : 0;

  // עד הזמן המשוער מתקדמים בקצב קבוע; אם לוקח יותר, ממשיכים להתקרב לאט בלי להגיע לסוף
  let frac = 0;
  if (current) {
    frac = elapsed < est ? (0.92 * elapsed) / est : 0.92 + 0.07 * (1 - Math.exp(-(elapsed - est) / est));
  }
  const allDone = !current && phases.every((p) => done.includes(p.id));
  const percent = allDone ? 100 : Math.min(99, Math.round(((finishedSec + frac * est) / total) * 100));

  const laterSec = phases
    .filter((p) => !done.includes(p.id) && p.id !== current)
    .reduce((s, p) => s + estimates[p.id], 0);
  const leftSec = Math.max(est - elapsed, 2) + laterSec;
  const currentLabel = phases.find((p) => p.id === current)?.label;

  return (
    <div className="progress-box" aria-live="polite">
      <div className="progress-top">
        <span className="progress-label">{allDone ? 'הסתיים' : currentLabel ? `${currentLabel}...` : ''}</span>
        <span className="progress-time">{allDone ? '' : current ? formatLeft(leftSec) : ''}</span>
      </div>
      <div
        className="bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="התקדמות"
      >
        <div className={`bar-fill ${allDone ? 'complete' : ''}`} style={{ width: `${percent}%` }} />
        <span className="bar-percent">{percent}%</span>
      </div>
      <ol className="bar-steps">
        {phases.map((p) => (
          <li key={p.id} className={done.includes(p.id) ? 'done' : p.id === current ? 'now' : ''}>{p.label}</li>
        ))}
      </ol>
      {status && current && <p className="bar-status">{status}</p>}
    </div>
  );
}
