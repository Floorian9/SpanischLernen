// Verben: Personen, Lückensatz, Aufgaben erzeugen, Konjugationstabelle, Eingaben prüfen.
// Verb-Eintrag: {id, es (Infinitiv), de, typ (ar|er|ir), f: [yo, tú, él, nosotros, vosotros, ellos], irr, ex ("… [Form] …"), exDe, u}
import { h, es } from './ui.js';
import { typed } from './es.js';
import { speak } from './tts.js';

export const PERS = ['yo', 'tú', 'él / ella / usted', 'nosotros', 'vosotros', 'ellos / ustedes'];

/** "¿Dónde [vives]?" → {pre, gap, post, plain} */
export function gapParts(ex) {
  const m = String(ex || '').match(/^(.*?)\[([^\]]+)\](.*)$/);
  return m ? { pre: m[1], gap: m[2], post: m[3], plain: m[1] + m[2] + m[3] } : null;
}
export const plain = (ex) => gapParts(ex)?.plain ?? ex ?? '';

/** Aufgaben für eine Verbkarte: Lückensatz (falls vorhanden) + Personen, n insgesamt */
export function tasks(v, n = 2) {
  const out = [];
  const g = gapParts(v.ex);
  let skip = -1;
  if (g) {
    skip = v.f.findIndex((x) => x.toLowerCase() === g.gap.toLowerCase());
    out.push({ kind: 'gap', ...g, answer: g.gap, p: skip });
  }
  const ps = [0, 1, 2, 3, 4, 5].filter((i) => i !== skip).sort(() => Math.random() - 0.5);
  while (out.length < n && ps.length) { const p = ps.shift(); out.push({ kind: 'pers', p, answer: v.f[p] }); }
  return out;
}

/** Ergebnis aller Eingaben → vorgeschlagene Bewertung (alles richtig 3, nur Akzente 2, sonst 1) */
export function gradeOf(results) {
  if (results.some((r) => r === 'bad')) return 1;
  return results.some((r) => r === 'accent') ? 2 : 3;
}

const inputEl = () => h('input', { type: 'text', class: 'cj-in', lang: 'es', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next' });

/** Aufgaben-Block mit Eingabefeldern. onDone(results) nach „Prüfen“ (Enter im letzten Feld). */
export function taskForm(v, list, onDone) {
  const ins = list.map(() => inputEl());
  const rows = list.map((t, i) => t.kind === 'gap'
    ? h('div', { class: 'cj-task' },
      h('div', { class: 'cj-gap', lang: 'es' }, t.pre, ins[i], t.post),
      h('small', { class: 'muted' }, v.exDe))
    : h('div', { class: 'cj-task cj-row' }, h('span', { class: 'cj-p', lang: 'es' }, PERS[t.p]), ins[i]));
  let done = false;
  const check = (giveUp = false) => {
    if (done) return;
    done = true;
    const res = list.map((t, i) => {
      const r = !giveUp && ins[i].value.trim() ? typed(t.answer, ins[i].value) : 'bad';
      ins[i].readOnly = true;
      ins[i].classList.add(r);
      if (r !== 'ok') ins[i].after(h('span', { class: 'cj-fix', lang: 'es' }, t.answer));
      return r;
    });
    document.activeElement?.blur?.();
    onDone(res);
  };
  ins.forEach((el, i) => el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (ins[i + 1]) ins[i + 1].focus(); else check();
  }));
  if (ins.length) ins[ins.length - 1].setAttribute('enterkeyhint', 'done');
  return { el: h('div', { class: 'cj-tasks' }, rows), check, focus: () => ins[0]?.focus(), get done() { return done; } };
}

/** Konjugationstabelle; mark = Personen-Indizes zum Hervorheben */
export function conjTable(v, mark = []) {
  return h('div', { class: 'cj-table' },
    h('div', { class: 'cj-head' },
      h('span', {}, es(v.es, 'es'), ' ', h('small', { class: 'muted' }, v.irr || 'regelmäßig')),
      h('button', { class: 'btn icon sm', 'aria-label': 'Alle Formen anhören', onclick: () => speak(formsText(v)) }, '🔊')),
    h('table', {}, h('tbody', {}, v.f.map((f, i) =>
      h('tr', { class: mark.includes(i) ? 'on' : null }, h('th', { lang: 'es' }, PERS[i]), h('td', { lang: 'es' }, f))))));
}

/** Text fürs Vorlesen der ganzen Tabelle */
export const formsText = (v) => v.f.join(', ');
