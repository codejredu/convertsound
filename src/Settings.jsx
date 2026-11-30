import { useEffect, useState } from 'react';

const KEY_URL = 'https://aistudio.google.com/apikey';

export default function Settings({ onClose, onSaved }) {
  const [apiKey, setApiKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [model, setModel] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.getSettings().then((s) => {
      setHasKey(s.hasKey);
      setModel(s.geminiModel);
    });
  }, []);

  const save = async () => {
    setSaving(true);
    await window.api.saveSettings({ apiKey: apiKey.trim(), geminiModel: model.trim() });
    setSaving(false);
    onSaved(Boolean(apiKey.trim()) || hasKey);
  };

  const openKeyPage = (e) => {
    e.preventDefault();
    window.api.openExternal(KEY_URL);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>הגדרות</h2>

        <div className="help">
          <b>איך משיגים מפתח חינמי (פעם אחת, כ-2 דקות):</b>
          <ol>
            <li>נכנסים ל-<a href="#" onClick={openKeyPage}>Google AI Studio</a> עם חשבון Google.</li>
            <li>לוחצים על <b>Create API key</b>. לא צריך כרטיס אשראי.</li>
            <li>מעתיקים את המפתח ומדביקים אותו כאן.</li>
          </ol>
          <small>ההקראה עצמה משתמשת בקולות של Microsoft Edge, ואין צורך במפתח בשבילה.</small>
        </div>

        <label className="field">
          <span>מפתח Gemini API</span>
          <input
            type="password"
            dir="ltr"
            placeholder={hasKey ? '•••••••• (שמור, אפשר להחליף)' : 'AIza...'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <small>המפתח נשמר מוצפן במחשב שלך בלבד.</small>
        </label>

        <div className="alert warn small">
          שימו לב: במסלול החינמי, Google רשאית להשתמש בתוכן שנשלח לשיפור המוצרים שלה.
          לא מומלץ להעלות הקלטות עם מידע אישי רגיש (למשל של תלמידים).
        </div>

        <details>
          <summary>הגדרות מתקדמות</summary>
          <label className="field">
            <span>מודל Gemini</span>
            <input dir="ltr" value={model} onChange={(e) => setModel(e.target.value)} />
            <small>ברירת מחדל: gemini-3.8-flash. אם מופיעה שגיאת "מודל לא נמצא", נסו gemini-flash-latest.</small>
          </label>
        </details>

        <div className="row end">
          <button className="ghost" onClick={onClose}>ביטול</button>
          <button className="primary" onClick={save} disabled={saving}>{saving ? 'שומר...' : 'שמירה'}</button>
        </div>
      </div>
    </div>
  );
}
