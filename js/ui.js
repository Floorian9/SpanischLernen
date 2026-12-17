// DOM-Helfer und wiederverwendbare Komponenten.
import { kvGet, kvSet } from './db.js';
import { CONFIG } from '../config.js';

/** h('div', {class:'x', onclick: fn}, 'text', child, …) */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}

// ---- Einstellungen (IndexedDB kv "prefs") ----
// goal: "min:20" | "cards:50"   speech: on | off   lang: es-ES | es-MX (Erkennung + Fallback-Stimme)
export const prefs = { theme: 'auto', newPerDay: CONFIG.newPerDay, retention: CONFIG.retention, goal: 'min:20', speech: 'on', lang: CONFIG.lang };

export async function loadPrefs() {
  Object.assign(prefs, await kvGet('prefs', {}));
  applyPrefs();
}
export async function setPref(k, v) {
  prefs[k] = v;
  await kvSet('prefs', { ...prefs });
  applyPrefs();
}
export function applyPrefs() {
  const root = document.documentElement;
  if (prefs.theme === 'auto') root.removeAttribute('data-theme');
  else root.dataset.theme = prefs.theme;
}

// ---- Komponenten ----
/** Spanischer Text mit lang-Attribut. */
export const es = (text, cls = 'es') => h('span', { lang: 'es', class: cls }, text);

/** Nomen mit Artikel: Artikel farbig nach Genus (el = blau, la = rot) */
export function noun(text, cls = 'es') {
  const m = String(text).match(/^(el|la|los|las)\s+(.*)$/i);
  if (!m) return es(text, cls);
  const g = /^(el|los)$/i.test(m[1]) ? 'm' : 'f';
  return h('span', { lang: 'es', class: cls }, h('span', { class: 'art ' + g }, m[1] + ' '), m[2]);
}

export function toast(msg, action) {
  const t = document.getElementById('toast');
  t.replaceChildren(h('span', {}, msg));
  if (action) t.append(h('button', { onclick: () => { t.hidden = true; action.fn(); } }, action.label));
  t.hidden = false;
  if (!action) setTimeout(() => { t.hidden = true; }, 3000);
}
