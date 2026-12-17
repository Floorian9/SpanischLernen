// Grammatik (#/grammar): Übersicht; #/grammar/<id> Mini-Lektion (Erklärung → Übungen); #/grammar/next nächste offene Lektion.
// Lektion: {id, t, s, sec: [{h, p (mit *fett*), ex: [[es, de]]}], x: [{q mit ___, a, o?: Auswahl, de}]}
import { h, es, toast } from '../ui.js';
import { loadAll } from '../content.js';
import { speak } from '../tts.js';
import { typed } from '../es.js';
import { lessons, lessonTimer, finishLesson, shuffle } from '../lesson.js';

/** "*ser* für …" → Knoten mit <b lang=es> */
const rich = (text) => String(text).split('*').map((part, i) => (i % 2 ? h('b', { lang: 'es' }, part) : part));

/** Übungssatz mit eingesetzter Lösung, ohne Hinweise in Klammern (zum Vorlesen) */
const solved = (x) => x.q.replace('___', x.a).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*→\s*/, ', ');

const sayBtn = (text) => h('button', { class: 'btn icon sm', 'aria-label': 'Anhören', onclick: () => speak(text) }, '🔊');

export async function render(root, args = []) {
  const list = (await loadAll(['grammar'])).flatMap(({ items }) => items);
  const done = await lessons();
  if (!list.length) { root.append(h('div', { class: 'card muted' }, 'Noch keine Grammatik-Lektionen vorhanden.')); return; }
  let id = args[0];
  if (id === 'next') id = (list.find((l) => !done[l.id]) || [...list].sort((a, b) => (done[a.id].ts || 0) - (done[b.id].ts || 0))[0]).id;
  const les = list.find((l) => l.id === id);
  if (les) return lesson(root, les, list);

  root.append(h('h2', {}, 'Grammatik'),
    h('p', { class: 'muted small' }, 'Kurze Lektionen: Regel lesen, Beispiele anhören, dann üben. Eine Lektion pro Tag hakt die Mini-Lektion ab.'),
    h('div', { class: 'card steps' }, list.map((l, i) => {
      const d = done[l.id];
      return h('a', { class: 'step', href: '#/grammar/' + l.id },
        h('span', { class: 'chk' + (d ? ' on' : ''), 'aria-hidden': 'true' }, d ? '✓' : String(i + 1)),
        h('span', { class: 'grow' }, h('b', {}, l.t), h('small', { class: 'muted' }, l.s + (d ? ` · beste Runde ${Math.round((d.best || 0) * 100)} %` : ''))),
        h('span', { class: 'muted' }, '›'));
    })));
}

// ---------- Lektion ----------
function lesson(parent, les, list) {
  const act = lessonTimer();
  const tick = () => act.tick();
  const root = h('div', {});
  parent.replaceChildren(root);
  root.addEventListener('click', tick);
  root.addEventListener('input', tick);
  const start = h('button', { class: 'btn primary wide', onclick: () => exercises(root, les, list, act) }, `Übungen starten (${les.x.length})`);
  root.append(
    h('h2', {}, les.t),
    ...les.sec.map((s) => h('div', { class: 'card gr-sec' },
      h('h3', {}, s.h),
      h('p', {}, rich(s.p)),
      s.ex?.length ? h('div', { class: 'gr-ex' }, s.ex.map(([e, d]) =>
        h('div', { class: 'rv-exline' }, h('div', {}, es(e), h('small', { class: 'muted' }, d)), sayBtn(e)))) : null)),
    start,
    h('div', { class: 'row-btns' }, h('a', { class: 'btn ghost', href: '#/grammar' }, 'Alle Lektionen')));
}

function exercises(root, les, list, act) {
  const queue = les.x.map((x) => ({ x, again: false }));
  const total = queue.length;
  let right = 0, pos = 0;
  const head = h('div', { class: 'rv-head' });
  const body = h('div', {});
  root.replaceChildren(head, body);
  window.scrollTo(0, 0);

  const next = () => {
    if (!queue.length) return end();
    const cur = queue.shift();
    const { x } = cur;
    pos++;
    head.replaceChildren(h('b', {}, les.t), h('span', { class: 'muted' }, cur.again ? 'Wiederholung' : `${Math.min(pos, total)} / ${total}`));
    const [pre, post] = x.q.split('___');
    const slot = h('span', { class: 'gr-slot' }, '…');
    const fb = h('div', { class: 'gr-fb', hidden: true });
    const btns = h('div', { class: 'row-btns' });
    const card = h('div', { class: 'card rv-card' },
      h('p', { class: 'gr-q', lang: 'es' }, pre, slot, post),
      h('p', { class: 'muted center' }, x.de), fb);
    body.replaceChildren(card, btns);

    const answer = (res, given) => {
      act.tick();
      const ok = res !== 'bad';
      if (ok && !cur.again) right++;
      if (!ok && !cur.again) queue.push({ x, again: true });
      slot.textContent = x.a;
      slot.className = 'gr-slot ' + (res === 'bad' ? 'bad' : res);
      fb.replaceChildren(
        h('p', { class: ok ? 'ok-text' : 'warn' }, res === 'ok' ? '✓ Richtig' : res === 'accent' ? '✓ Richtig – achte auf die Akzente' : `✗ Richtig ist: ${x.a}` + (given ? ` (deine Antwort: ${given})` : '')),
        h('div', { class: 'rv-exline' }, es(solved(x)), sayBtn(solved(x))));
      fb.hidden = false;
      speak(solved(x));
      const w = h('button', { class: 'btn primary wide', onclick: next }, 'Weiter');
      btns.replaceChildren(w);
      setTimeout(() => w.focus(), 0);
    };

    if (x.o) {
      const opts = shuffle(x.o).map((o) => h('button', { class: 'opt', lang: 'es', onclick: () => {
        opts.forEach((b) => { b.disabled = true; if (b.textContent === x.a) b.classList.add('ok'); else if (b.textContent === o) b.classList.add('bad'); });
        answer(o === x.a ? 'ok' : 'bad');
      } }, o));
      card.append(h('div', { class: 'opts' }, opts));
    } else {
      const inp = h('input', { type: 'text', class: 'cj-in gr-in', lang: 'es', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': 'Antwort' });
      const check = () => {
        if (inp.readOnly) return;
        inp.readOnly = true;
        const v = inp.value.trim();
        answer(v ? typed(x.a, v) : 'bad', v);
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
      fb.before(inp);
      btns.replaceChildren(
        h('button', { class: 'btn ghost', onclick: () => { inp.value = ''; check(); } }, 'Weiß nicht'),
        h('button', { class: 'btn primary', onclick: check }, 'Prüfen'));
      setTimeout(() => inp.focus(), 50);
    }
  };

  const end = async () => {
    const best = right / total;
    let reached = false;
    try { reached = await finishLesson(les.id, act, { best }); } catch (e) { console.error(e); toast('Speichern fehlgeschlagen: ' + e.message); }
    const i = list.indexOf(les);
    const nxt = list[i + 1];
    head.replaceChildren();
    body.replaceChildren(
      h('h2', {}, reached ? '🎉 Tagesziel erreicht!' : 'Lektion geschafft'),
      h('div', { class: 'card' },
        h('p', {}, `${right} von ${total} beim ersten Versuch richtig (${Math.round(best * 100)} %).`),
        h('p', { class: 'muted' }, best >= 0.8 ? '¡Muy bien!' : 'Lies die Regel noch einmal und wiederhole die Lektion in ein paar Tagen.')),
      h('div', { class: 'row-btns' },
        nxt ? h('a', { class: 'btn primary', href: '#/grammar/' + nxt.id }, 'Nächste Lektion') : null,
        h('button', { class: 'btn', onclick: () => { lesson(root.parentNode, les, list); window.scrollTo(0, 0); } }, 'Nochmal'),
        h('a', { class: 'btn', href: '#/home' }, 'Übersicht')));
  };
  next();
}
