// שפות זמינות. code = קוד השפה (גם תחילית הקולות), en = שם באנגלית לבינה המלאכותית, sample = משפט לדוגמת קול
export const LANGUAGES = [
  { code: 'he', name: 'עברית', en: 'Hebrew', sample: 'שלום, כך נשמע הקול שבחרתם להקראה.' },
  { code: 'en', name: 'אנגלית', en: 'English', sample: 'Hello, this is how the voice you chose sounds.' },
  { code: 'ar', name: 'ערבית', en: 'Arabic', sample: 'مرحبا، هكذا يبدو الصوت الذي اخترته.' },
  { code: 'ru', name: 'רוסית', en: 'Russian', sample: 'Здравствуйте, так звучит выбранный вами голос.' },
  { code: 'fr', name: 'צרפתית', en: 'French', sample: 'Bonjour, voici la voix que vous avez choisie.' },
  { code: 'es', name: 'ספרדית', en: 'Spanish', sample: 'Hola, así suena la voz que has elegido.' },
  { code: 'de', name: 'גרמנית', en: 'German', sample: 'Hallo, so klingt die Stimme, die Sie gewählt haben.' },
  { code: 'it', name: 'איטלקית', en: 'Italian', sample: 'Ciao, ecco come suona la voce che hai scelto.' },
  { code: 'pt', name: 'פורטוגזית', en: 'Portuguese', sample: 'Olá, é assim que soa a voz que você escolheu.' },
  { code: 'am', name: 'אמהרית', en: 'Amharic', sample: 'ሰላም፣ የመረጡት ድምፅ እንደዚህ ይሰማል።' },
  { code: 'uk', name: 'אוקראינית', en: 'Ukrainian', sample: 'Привіт, так звучить голос, який ви обрали.' },
  { code: 'zh', name: 'סינית', en: 'Chinese (Simplified)', sample: '你好，这就是你选择的声音。' },
  { code: 'ja', name: 'יפנית', en: 'Japanese', sample: 'こんにちは、これがあなたが選んだ声です。' },
];

export const RATES = [
  { id: '-30%', label: 'איטי מאוד' },
  { id: '-15%', label: 'איטי (מתאים ללימוד)' },
  { id: '+0%', label: 'רגיל' },
  { id: '+15%', label: 'מהיר' },
  { id: '+30%', label: 'מהיר מאוד' },
];

export const PITCHES = [
  { id: '-8%', label: 'נמוך' },
  { id: '+0%', label: 'רגיל' },
  { id: '+8%', label: 'גבוה' },
];

// "he-IL-HilaNeural" ← "Hila (ישראל) · נשי"
export function voiceLabel(v) {
  const [, region, rest = ''] = v.id.split('-');
  const name = rest.replace(/Neural$/, '').replace(/Multilingual/, ' · רב-לשוני');
  const gender = v.gender === 'Female' ? 'נשי' : v.gender === 'Male' ? 'גברי' : '';
  return `${name} (${region})${gender ? ' · ' + gender : ''}`;
}
