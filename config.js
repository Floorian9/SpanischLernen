// Konfiguration. Hier steht nie der API-Key (der liegt nur in IndexedDB, Store "kv").
export const CONFIG = {
  version: '0.1.0',        // erhöhen → Service Worker lädt neu, App zeigt „Update verfügbar“
  lang: 'es-ES',           // Spracherkennung + Fallback-Stimme; Einstellungen (prefs.lang) haben Vorrang
  voiceId: '',             // Standard-voice_id; Einstellungen (kv) haben Vorrang
  ttsModel: 'eleven_multilingual_v2',
  newPerDay: 10,
  retention: 0.9,
};
