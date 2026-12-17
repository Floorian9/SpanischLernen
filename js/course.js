// Alle Texte des Kurses, so wie die Ansichten sie mit speak() abspielen (gleicher Text → gleiche Aufnahme).
// Neue Ansichten mit speak() → hier UND in tools/audio.py (course_texts) ergänzen.
import { loadAll } from './content.js';
import { plain, formsText } from './verbs.js';

export const solvedGrammar = (x) => x.q.replace('___', x.a).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*→\s*/, ', ');

export async function courseTexts() {
  const out = [];
  for (const { items } of await loadAll()) for (const it of items) {
    if (it.ty === 'vocab') out.push(it.es, it.ex);
    else if (it.ty === 'verb') out.push(it.es, plain(it.ex), formsText(it), ...(it.f || []));
    else if (it.ty === 'grammar') {
      for (const s of it.sec || []) for (const [e] of s.ex || []) out.push(e);
      for (const x of it.x || []) out.push(solvedGrammar(x));
    }
    else if (it.ty === 'drill') out.push(it.p, ...(it.a || []));
    else if (it.ty === 'dialog') out.push(...(it.l || []).map((l) => l[1]));
  }
  try {
    let mp = await (await fetch('data/minpairs.json')).json();
    if (!Array.isArray(mp)) mp = mp.d || [];
    for (const p of mp) out.push(p[0], p[1]);
  } catch {}
  out.push(TEST_TEXT);
  return out.filter(Boolean);
}

export const TEST_TEXT = 'Hola, ¿cómo estás? Me gusta el español.';
