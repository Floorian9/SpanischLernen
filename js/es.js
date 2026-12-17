// Spanisch-Helfer: Artikel/Genus, Normalisierung für Vergleiche, Levenshtein.
const ART = /^(el|la|los|las)\s+/i;

/** "la mesa" → {art:'la', g:'f', pl:false, word:'mesa'}; ohne Artikel → null */
export function article(es) {
  const m = String(es).match(ART);
  if (!m) return null;
  const a = m[1].toLowerCase();
  return { art: a, g: a === 'el' || a === 'los' ? 'm' : 'f', pl: a === 'los' || a === 'las', word: es.slice(m[0].length) };
}
export const genderOf = (es) => article(es)?.g || '';

const NUM = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce',
  'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte'];

/** Für Vergleiche: klein, ohne Satzzeichen und Akzente (ñ bleibt), Ziffern 0–20 als Wörter */
export function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/\b(\d{1,2})\b/g, (m, n) => (+n <= 20 ? NUM[+n] : m))
    .replace(/ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0001/g, 'ñ')
    .replace(/[¿¡?!.,;:"'«»()\-–—…]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function lev(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Ähnlichkeit 0–1 zwischen Zieltext und erkanntem Text */
export function score(target, heard) {
  const a = norm(target), b = norm(heard);
  if (!a || !b) return 0;
  return Math.max(0, 1 - lev(a, b) / Math.max(a.length, b.length));
}

/** Tippvergleich: Akzente zählen als „fast richtig“ */
export function typed(target, input) {
  const t = String(target).trim().toLowerCase().replace(/[¿¡?!.,]/g, '').replace(/\s+/g, ' ');
  const i = String(input).trim().toLowerCase().replace(/[¿¡?!.,]/g, '').replace(/\s+/g, ' ');
  if (t === i) return 'ok';
  return norm(t) === norm(i) ? 'accent' : 'bad';
}
