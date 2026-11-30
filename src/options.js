// שפות זמינות. en = שם באנגלית לבינה המלאכותית, sample = משפט לדוגמת קול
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

// קולות Gemini. כל קול יכול לקרוא בכל השפות
export const VOICES = [
  { id: 'Kore', gender: 'f', desc: 'יציב וברור' },
  { id: 'Aoede', gender: 'f', desc: 'קליל' },
  { id: 'Leda', gender: 'f', desc: 'צעיר' },
  { id: 'Zephyr', gender: 'f', desc: 'בהיר' },
  { id: 'Sulafat', gender: 'f', desc: 'חם' },
  { id: 'Vindemiatrix', gender: 'f', desc: 'עדין' },
  { id: 'Achernar', gender: 'f', desc: 'רך' },
  { id: 'Despina', gender: 'f', desc: 'חלק' },
  { id: 'Erinome', gender: 'f', desc: 'צלול' },
  { id: 'Gacrux', gender: 'f', desc: 'בוגר' },
  { id: 'Charon', gender: 'm', desc: 'מסביר, אינפורמטיבי' },
  { id: 'Puck', gender: 'm', desc: 'עליז' },
  { id: 'Orus', gender: 'm', desc: 'יציב' },
  { id: 'Iapetus', gender: 'm', desc: 'צלול' },
  { id: 'Achird', gender: 'm', desc: 'ידידותי' },
  { id: 'Sadaltager', gender: 'm', desc: 'בקיא' },
  { id: 'Algieba', gender: 'm', desc: 'חלק' },
  { id: 'Schedar', gender: 'm', desc: 'שקול' },
  { id: 'Fenrir', gender: 'm', desc: 'נלהב' },
  { id: 'Algenib', gender: 'm', desc: 'מחוספס' },
];

// סגנונות הקראה (הוראה לקריין)
export const STYLES = [
  { id: '', label: 'רגיל' },
  { id: 'Read the following slowly and very clearly, like a teacher reading to students', label: 'מורה: איטי וברור' },
  { id: 'Read the following warmly and gently, like telling a story to young children', label: 'סיפור לילדים' },
  { id: 'Read the following in a calm, professional narrator voice, like an audiobook', label: 'ספר מוקלט' },
  { id: 'Read the following in an energetic, enthusiastic tone', label: 'אנרגטי' },
  { id: 'Read the following quickly but clearly', label: 'מהיר' },
];
