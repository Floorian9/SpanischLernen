import { h, es, prefs, setPref, toast } from '../ui.js';
import { canListen, micPanel, ERR } from '../speech.js';
import { exportBackup, importBackup } from '../db.js';
import { refreshCtx, session } from '../plan.js';
import { item, splitId } from '../content.js';
import { courseTexts, TEST_TEXT } from '../course.js';
import { getTts, setTts, MODELS, speak, estimate, preload, cacheStats, clearCache, listVoices, repoAudio } from '../tts.js';
import { CONFIG } from '../../config.js';
import { plain, formsText } from '../verbs.js';

const sel = (key, label, opts, num = false) => {
  const s = h('select', { 'aria-label': label, onchange: async () => { await setPref(key, num ? +s.value : s.value); await refreshCtx(); } },
    opts.map(([v, t]) => h('option', { value: v, selected: String(prefs[key]) === String(v) }, t)));
  return s;
};
const row = (label, ctl) => h('div', { class: 'row' }, h('span', {}, label), ctl);

async function doExport() {
  const data = await exportBackup();
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = h('a', { href: url, download: `spanisch-backup-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Backup exportiert');
}

async function doImport(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!confirm('Alle aktuellen Karten, Verläufe und Einstellungen werden durch das Backup ersetzt. Fortfahren?')) return;
    await importBackup(data);
    toast('Backup importiert – App wird neu geladen');
    setTimeout(() => location.reload(), 800);
  } catch (e) { toast('Import fehlgeschlagen: ' + e.message); }
}

// ---------- Sprachausgabe ----------
const fmtMB = (b) => (b / 1048576).toFixed(1) + ' MB';

/** Alle Texte, die zu den Karten einer Sitzung vorgelesen werden können */
function textsOf(cards) {
  const out = [];
  for (const c of cards) {
    const it = item(splitId(c.id)[0]);
    if (!it) continue;
    if (it.es) out.push(it.es);
    if (it.ex) out.push(plain(it.ex));
    if (it.ty === 'verb') out.push(formsText(it));
    if (it.p) out.push(it.p);
    if (Array.isArray(it.a)) out.push(...it.a);
    if (it.ty === 'verb') out.push(...(it.f || []));
  }
  return out;
}

async function ttsSection() {
  const c = await getTts();
  const status = h('p', { class: 'muted small' });
  const key = h('input', { type: 'password', placeholder: 'API-Key', value: c.apiKey, autocomplete: 'off', 'aria-label': 'ElevenLabs API-Key',
    onchange: async () => { await setTts({ apiKey: key.value.trim() }); refresh(); } });
  const voice = h('select', { 'aria-label': 'Stimme', onchange: async () => { await setTts({ voiceId: voice.value }); refresh(); } });
  const setVoices = (vs) => {
    const list = vs.some((v) => v.id === c.voiceId) || !c.voiceId ? vs : [{ id: c.voiceId, name: c.voiceId }, ...vs];
    voice.replaceChildren(h('option', { value: '' }, '– Stimme wählen –'),
      ...list.map((v) => h('option', { value: v.id, selected: v.id === c.voiceId }, v.name + (v.lang ? ` (${v.lang})` : ''))));
  };
  setVoices([]);
  const model = h('select', { 'aria-label': 'Modell', onchange: async () => { await setTts({ model: model.value }); refresh(); } },
    MODELS.map(([v, t]) => h('option', { value: v, selected: v === c.model }, t)));
  const bar = h('progress', { hidden: true, max: 1, value: 0 });

  const repo = await repoAudio();
  async function refresh() {
    const s = await cacheStats();
    status.textContent = (repo.set.size ? `Kurs-Aufnahmen: ${repo.set.size.toLocaleString('de-DE')}${repo.name ? ' (Stimme ' + repo.name + ')' : ''}. ` : 'Noch keine Kurs-Aufnahmen. ')
      + (c.apiKey && c.voiceId ? 'Eigener Key aktiv für Texte ohne Aufnahme. ' : 'Texte ohne Aufnahme spricht die Geräte-Stimme. ')
      + `Auf dem Gerät: ${s.n.toLocaleString('de-DE')} Clips, ${fmtMB(s.bytes)}.`;
  }
  refresh();

  const loadVoices = async () => {
    if (!c.apiKey) return toast('Erst den API-Key eintragen');
    try { setVoices(await listVoices(c.apiKey)); toast('Stimmen geladen'); }
    catch (e) { toast('Stimmen laden fehlgeschlagen: ' + e.message + ' (Key ohne Recht „Stimmen lesen“? Dann Voice-ID in config.js voiceId eintragen)'); }
  };
  const test = async () => { await speak(TEST_TEXT); refresh(); };

  // Vorladen: heute (Karten der Tagessitzung) oder ganzer Kurs. Nur Fehlendes kostet Credits → jederzeit fortsetzbar.
  let ctl = null, lock = null;
  const credits = (n) => (c.model.includes('flash') ? Math.ceil(n / 2) : n).toLocaleString('de-DE');
  const pre = (btn, label, getTexts, what) => async () => {
    if (ctl) { if (btn.dataset.run) ctl.abort(); return; }
    btn.textContent = 'Zähle …';
    const texts = await getTexts();
    const e = await estimate(texts);
    btn.textContent = label;
    if (!e.todo) return toast(e.none ? `Nichts zu laden: ${e.none} Texte ohne Aufnahme (Geräte-Stimme)` : `Alles schon gespeichert (${e.n} Texte)`);
    const lines = [`${what}: ${e.todo.toLocaleString('de-DE')} von ${e.n.toLocaleString('de-DE')} Texten fehlen noch auf dem Gerät.`];
    if (e.repo) lines.push(`• ${e.repo.toLocaleString('de-DE')} Kurs-Aufnahmen herunterladen (kostenlos, ca. ${Math.max(1, Math.round(e.repo * 12 / 1024))} MB – am besten im WLAN).`);
    if (e.chars) lines.push(`• ${(e.todo - e.repo).toLocaleString('de-DE')} Texte über deinen Key: ${e.chars.toLocaleString('de-DE')} Zeichen ≈ ${credits(e.chars)} Credits. Stimme/Modell danach nicht wechseln.`);
    if (e.none) lines.push(`• ${e.none.toLocaleString('de-DE')} Texte ohne Aufnahme → Geräte-Stimme.`);
    lines.push('Bildschirm bleibt an; Abbrechen und später Fortsetzen ist kostenlos. Jetzt laden?');
    if (!confirm(lines.join('\n'))) return;
    ctl = new AbortController();
    btn.dataset.run = '1';
    btn.textContent = 'Abbrechen';
    bar.hidden = false; bar.value = 0;
    try { lock = await navigator.wakeLock?.request('screen'); } catch {}
    try {
      const r = await preload(texts, (d, t, f) => { bar.value = d / t; status.textContent = `Lade … ${d} / ${t}` + (f ? ` (${f} Fehler)` : ''); }, ctl.signal);
      toast(ctl.signal.aborted ? 'Vorladen angehalten – später fortsetzen' : r.failed ? `Fertig, ${r.failed} Texte fehlgeschlagen – nochmal starten` : 'Vorladen fertig');
    } catch (err) { toast('Vorladen abgebrochen: ' + err.message); }
    lock?.release().catch(() => {}); lock = null;
    ctl = null; delete btn.dataset.run; bar.hidden = true; btn.textContent = label;
    refresh();
  };
  const btnPre = h('button', { class: 'btn' }, 'Heutige Karten vorladen');
  btnPre.onclick = pre(btnPre, 'Heutige Karten vorladen', async () => textsOf(await session('daily')), 'Heutige Karten');
  const btnAll = h('button', { class: 'btn' }, 'Ganzen Kurs vorladen');
  btnAll.onclick = pre(btnAll, 'Ganzen Kurs vorladen', courseTexts, 'Ganzer Kurs');

  return [
    h('h3', {}, 'Sprachausgabe'),
    h('div', { class: 'card' },
      h('div', { class: 'row' }, btnAll, h('button', { class: 'btn', onclick: test }, 'Testen')),
      h('div', { class: 'row' }, btnPre),
      h('details', { open: !!c.apiKey },
        h('summary', {}, 'Eigener ElevenLabs-Key (optional)'),
        h('p', { class: 'muted small' }, 'Nur nötig für Texte ohne Kurs-Aufnahme (z. B. neue Inhalte). Sonst spricht dort die Geräte-Stimme.'),
        row('API-Key', key),
        row('Stimme', voice),
        row('Modell', model),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: loadVoices }, 'Stimmen laden'))),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: async () => { if (confirm('Auf dem Gerät gespeicherte Audios löschen? Kurs-Aufnahmen lassen sich kostenlos neu laden, über den Key erzeugte kosten wieder Credits.')) { await clearCache(); refresh(); } } }, 'Gespeicherte Audios löschen')),
      bar, status),
    h('p', { class: 'muted small' }, '„Ganzen Kurs vorladen“ speichert alle Aufnahmen auf dem Gerät – danach läuft alles offline. Ein Key bleibt nur auf diesem Gerät (nicht im Backup); am besten nur mit Text-to-Speech-Recht und Credit-Limit. „Langsam“ nutzt dieselbe Aufnahme.'),
  ];
}

// ---------- Sprechen ----------
function speechSection() {
  const ok = canListen();
  const test = h('div', {});
  const openTest = () => {
    const sample = 'Me gustaría una mesa para dos, por favor.';
    const mic = micPanel([sample]);
    test.replaceChildren(h('p', { class: 'small' }, 'Sag: ', es(sample, 'es sm')), mic.el);
    mic.toggle();
  };
  return [
    h('h3', {}, 'Sprechen'),
    h('div', { class: 'card' },
      row('Variante', sel('lang', 'Variante', [['es-ES', 'Spanien (es-ES)'], ['es-MX', 'Lateinamerika (es-MX)']])),
      row('Spracherkennung', sel('speech', 'Spracherkennung', [['on', 'An'], ['off', 'Aus (Selbstbewertung)']])),
      h('div', { class: 'row' }, h('span', { class: 'muted small' }, ok ? 'Im Browser verfügbar.' : ERR.unsupported),
        ok ? h('button', { class: 'btn', onclick: openTest }, 'Mikro testen') : null),
      test),
    h('p', { class: 'muted small' }, 'Variante gilt für Erkennung und Geräte-Stimme. Die ElevenLabs-Stimme bestimmst du oben über die Stimmenauswahl (für Spanien eine Stimme mit spanischem Akzent). Chrome schickt die Sprache zur Erkennung meist an Google-Server (Internet nötig). Die vorgeschlagene Bewertung lässt sich immer überschreiben.'),
  ];
}

export async function render(root) {
  const file =h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: () => doImport(file.files[0]) });
  root.append(
    h('h2', {}, 'Einstellungen'),
    h('div', { class: 'card' },
      row('Design', sel('theme', 'Design', [['auto', 'System'], ['light', 'Hell'], ['dark', 'Dunkel']])),
      ),
    h('h3', {}, 'Lernen'),
    h('div', { class: 'card' },
      row('Neue Karten pro Tag', sel('newPerDay', 'Neue Karten pro Tag', [0, 5, 10, 15, 20, 30].map((n) => [n, String(n)]), true)),
      row('Tagesziel', sel('goal', 'Tagesziel', [['min:10', '10 Min'], ['min:15', '15 Min'], ['min:20', '20 Min'], ['min:30', '30 Min'],
        ['cards:30', '30 Karten'], ['cards:50', '50 Karten'], ['cards:100', '100 Karten']])),
      row('Zielretention', sel('retention', 'Zielretention', [[0.8, '80 %'], [0.85, '85 %'], [0.9, '90 % (Standard)'], [0.95, '95 %']], true))),
    h('p', { class: 'muted small' }, 'Höhere Retention = mehr Wiederholungen, dafür seltener vergessen. Der Streak zählt Tage mit erreichtem Tagesziel.'),
    ...await ttsSection(),
    ...speechSection(),
    h('h3', {}, 'Backup'),
    h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Enthält Karten, Verlauf und Einstellungen – ohne Audio und ohne API-Key.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: doExport }, 'Exportieren'),
        h('button', { class: 'btn', onclick: () => file.click() }, 'Importieren'), file)),
    h('div', { class: 'card' }, h('a', { class: 'btn wide', href: '#/help' }, 'Anleitung öffnen')),
    h('p', { class: 'muted' }, 'Version ' + CONFIG.version),
  );
}
