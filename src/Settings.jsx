import { useState } from 'react';
import { DEFAULTS } from './gemini.js';

export default function Settings({ settings, onSave, onClose }) {
  const [form, setForm] = useState(settings);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>הגדרות</h2>

        <div className="help">
          <b>איך משיגים מפתח חינמי (פעם אחת, כ-2 דקות):</b>
          <ol>
            <li>
              נכנסים ל-
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>
              {' '}עם חשבון Google.
            </li>
            <li>לוחצים על <b>Create API key</b>. לא צריך כרטיס אשראי.</li>
            <li>מעתיקים את המפתח ומדביקים אותו כאן.</li>
          </ol>
        </div>

        <label className="field">
          <span>מפתח Gemini API</span>
          <input type="password" dir="ltr" placeholder="AIza..." value={form.apiKey} onChange={set('apiKey')} />
          <small>המפתח נשמר רק בדפדפן הזה ונשלח רק ל-Google. במחשב משותף, כדאי למחוק אותו בסיום.</small>
        </label>

        <div className="alert warn small">
          במסלול החינמי, Google רשאית להשתמש בתוכן שנשלח לשיפור המוצרים שלה.
          לא מומלץ להעלות הקלטות עם מידע אישי רגיש (למשל של תלמידים).
        </div>

        <details>
          <summary>הגדרות מתקדמות</summary>
          <label className="field">
            <span>מודל לתמלול ולתרגום</span>
            <input dir="ltr" value={form.textModel} onChange={set('textModel')} />
            <small>ברירת מחדל: {DEFAULTS.textModel}. חלופה: gemini-flash-latest</small>
          </label>
          <label className="field">
            <span>מודל הקראה</span>
            <input dir="ltr" value={form.ttsModel} onChange={set('ttsModel')} />
            <small>ברירת מחדל: {DEFAULTS.ttsModel}</small>
          </label>
        </details>

        <div className="row end">
          {settings.apiKey && (
            <button className="ghost danger" onClick={() => onSave({ ...form, apiKey: '' })}>מחיקת המפתח</button>
          )}
          <button className="ghost" onClick={onClose}>ביטול</button>
          <button className="primary" onClick={() => onSave({ ...form, apiKey: form.apiKey.trim() })}>שמירה</button>
        </div>
      </div>
    </div>
  );
}
