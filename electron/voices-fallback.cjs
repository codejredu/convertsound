// רשימת קולות גיבוי, למקרה שלא ניתן לטעון את הרשימה המלאה מהשירות
const v = (id, gender) => ({ id, locale: id.split('-').slice(0, 2).join('-'), gender });

module.exports = [
  v('he-IL-HilaNeural', 'Female'), v('he-IL-AvriNeural', 'Male'),
  v('en-US-AriaNeural', 'Female'), v('en-US-JennyNeural', 'Female'), v('en-US-GuyNeural', 'Male'),
  v('en-US-AndrewNeural', 'Male'), v('en-GB-SoniaNeural', 'Female'), v('en-GB-RyanNeural', 'Male'),
  v('ar-SA-ZariyahNeural', 'Female'), v('ar-SA-HamedNeural', 'Male'),
  v('ar-EG-SalmaNeural', 'Female'), v('ar-EG-ShakirNeural', 'Male'),
  v('ru-RU-SvetlanaNeural', 'Female'), v('ru-RU-DmitryNeural', 'Male'),
  v('fr-FR-DeniseNeural', 'Female'), v('fr-FR-HenriNeural', 'Male'),
  v('es-ES-ElviraNeural', 'Female'), v('es-ES-AlvaroNeural', 'Male'),
  v('de-DE-KatjaNeural', 'Female'), v('de-DE-ConradNeural', 'Male'),
  v('it-IT-ElsaNeural', 'Female'), v('it-IT-DiegoNeural', 'Male'),
  v('pt-BR-FranciscaNeural', 'Female'), v('pt-BR-AntonioNeural', 'Male'),
  v('am-ET-MekdesNeural', 'Female'), v('am-ET-AmehaNeural', 'Male'),
  v('uk-UA-PolinaNeural', 'Female'), v('uk-UA-OstapNeural', 'Male'),
  v('zh-CN-XiaoxiaoNeural', 'Female'), v('zh-CN-YunxiNeural', 'Male'),
  v('ja-JP-NanamiNeural', 'Female'), v('ja-JP-KeitaNeural', 'Male'),
];
