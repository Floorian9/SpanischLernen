// Konfiguration. Hier steht nie der API-Key (der liegt nur in IndexedDB, Store "kv").
export const CONFIG = {
  version: '0.9.0',        // erhöhen → Service Worker lädt neu, App zeigt „Update verfügbar“
  lang: 'es-ES',           // Spracherkennung + Fallback-Stimme; Einstellungen (prefs.lang) haben Vorrang
  voiceId: 'JbrH2BtbUMVi3ngghEHo', // „Dani“ (es-ES); Standard-voice_id für eigenen Key; Einstellungen (kv) haben Vorrang
  ttsModel: 'eleven_multilingual_v2',
  newPerDay: 10,
  retention: 0.9,
};
