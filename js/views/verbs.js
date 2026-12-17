// Verben (#/verbs): Liste mit Konjugationstabellen, freier Konjugationstrainer (#/verbs/train) ohne SRS.
// Trainingszeit zählt fürs Tagesziel (Log "#verbs").
import { h, es } from '../ui.js';
import { loadAll, NEW_TYPE } from '../content.js';
import { addCards, activity } from '../plan.js';
import { speak } from '../tts.js';
import { norm } from '../es.js';
import { conjTable, taskForm, tasks, plain } from '../verbs.js';
import { cardMap, stateOf } from './vocab.js';

const ROUNDS = 10;
const FILTERS = [['', 'Alle Verben'], ['irr', 'Unregelmäßige'], ['reg', 'Regelmäßige'], ['learn', 'Meine Verbkarten']];

export async function render(root, args = []) {
  const verbs = (await loadAll(['verb'])).flatMap(({ items }) => items);
  const cards = await cardMap();
  root.append(h('h2', {}, 'Verben'));
  if (!verbs.length) { root.append(h('div', { class: 'card muted' }, 'Noch keine Verbpakete vorhanden.')); return; }
  if (args[0] === 'train') return train(root, verbs, cards, args[1] || '');

  const q = h('input', { type: 'text', placeholder: 'Suchen (Spanisch oder Deutsch)', 'aria-label': 'Suchen', autocomplete: 'off' });
  const fl = h('select', { 'aria-label': 'Auswahl' }, FILTERS.map(([v, l]) => h('option', { value: v }, l)));
  const info = h('p', { class: 'muted small' });
  const list = h('div', { class: 'card steps' });
  const go = h('a', { class: 'btn primary wide', href: '#/verbs/train' }, 'Konjugation trainieren');
  root.append(h('div', { class: 'card' },
    h('p', { class: 'muted small', style: 'margin-top:0' }, `${ROUNDS} Formen tippen – ohne Einfluss auf die Karten. Verbkarten kommen außerdem automatisch bei den neuen Karten.`), go),
    h('div', { class: 'filters' }, q, fl), info, list);

  const cardOf = (v) => cards.get(v.id + ':' + NEW_TYPE.verb);
  const match = (v, f) => f === 'irr' ? !!v.irr : f === 'reg' ? !v.irr : f === 'learn' ? !!cardOf(v) : true;

  function row(v) {
    const card = cardOf(v);
    const stt = stateOf(card);
    const body = h('div', { class: 'vbody' });
    const det = h('details', { class: 'vrow' },
      h('summary', { class: 'step' },
        h('span', { class: 'grow' }, es(v.es, 'es sm'), h('small', { class: 'muted' }, v.de + (v.irr ? ' · ' + v.irr : ''))),
        h('span', { class: 'badge' + (stt.key === 'sicher' ? ' new' : '') }, stt.key === 'none' ? '–' : stt.label)),
      body);
    det.addEventListener('toggle', () => {
      if (!det.open || body.childElementCount) return;
      const ex = plain(v.ex);
      body.append(...[conjTable(v),
        ex ? h('div', { class: 'rv-exline' }, h('div', {}, es(ex), h('small', { class: 'muted' }, v.exDe || '')),
          h('button', { class: 'btn icon sm', 'aria-label': 'Beispiel anhören', onclick: () => speak(ex) }, '🔊')) : null,
        v.u ? h('p', { class: 'warn small' }, '⚠ Eintrag unsicher – bitte gegenprüfen.') : null,
        card ? null : h('button', { class: 'btn', onclick: async (e) => {
          const id = v.id + ':' + NEW_TYPE.verb;
          await addCards([id]);
          cards.set(id, { id, st: 0 });
          e.target.replaceWith(h('span', { class: 'muted small' }, '✓ Karte angelegt – kommt bei den neuen Karten.'));
        } }, 'Als Karte anlegen')].filter(Boolean));
    });
    return det;
  }

  function draw() {
    const term = norm(q.value.trim());
    const hits = verbs.filter((v) => match(v, fl.value) && (!term || norm(v.es + ' ' + v.de).includes(term)));
    info.textContent = `${hits.length} von ${verbs.length} Verben`;
    list.replaceChildren(...(hits.length ? hits.map(row) : [h('p', { class: 'muted center' }, 'Nichts gefunden.')]));
    go.href = '#/verbs/train' + (fl.value ? '/' + fl.value : '');
  }
  q.addEventListener('input', draw);
  fl.addEventListener('change', draw);
  draw();
}

// ---------- Freier Trainer ----------
function train(root, verbs, cards, f) {
  let pool = verbs.filter((v) => f === 'irr' ? v.irr : f === 'reg' ? !v.irr : f === 'learn' ? cards.has(v.id + ':' + NEW_TYPE.verb) : true);
  if (!pool.length) pool = verbs;
  const act = activity('verbs');
  const head = h('div', { class: 'rv-head' });
  const body = h('div', {});
  root.append(head, body);
  let n = 0, ok = 0;
  const wrong = [];

  const next = () => {
    if (n >= ROUNDS) return end();
    act.tick();
    const v = pool[Math.floor(Math.random() * pool.length)];
    // Abwechselnd Lückensatz und Person
    const t = tasks(v, 2)[n % 2 && v.ex ? 1 : 0];
    head.replaceChildren(h('b', {}, 'Konjugation trainieren'), h('span', { class: 'muted' }, `${n + 1} / ${ROUNDS}`));
    const nextBtn = h('button', { class: 'btn primary', onclick: () => { n++; next(); } }, 'Weiter');
    const checkBtn = h('button', { class: 'btn primary', onclick: () => form.check() }, 'Prüfen');
    const back = h('div', { class: 'rv-back', hidden: true });
    const form = taskForm(v, [t], ([r]) => {
      act.tick();
      if (r !== 'bad') ok++; else wrong.push(v);
      back.replaceChildren(conjTable(v, [t.p]));
      back.hidden = false;
      checkBtn.replaceWith(nextBtn);
      setTimeout(() => nextBtn.focus(), 0);
      if (t.kind === 'gap') speak(t.plain); else speak(v.f[t.p]);
    });
    body.replaceChildren(
      h('div', { class: 'card rv-card' },
        h('div', { class: 'center' }, es(v.es, 'es big')), h('p', { class: 'de center' }, v.de),
        form.el, back),
      h('div', { class: 'row-btns' }, h('button', { class: 'btn ghost', onclick: async () => { await act.flush(); location.hash = '#/verbs'; } }, 'Beenden'), checkBtn));
    setTimeout(() => form.focus(), 50);
  };

  const end = async () => {
    const reached = await act.flush();
    head.replaceChildren();
    const uniq = [...new Map(wrong.map((v) => [v.id, v])).values()];
    body.replaceChildren(
      h('h2', {}, reached ? '🎉 Tagesziel erreicht!' : 'Fertig'),
      h('div', { class: 'card' }, h('p', {}, `${ok} von ${ROUNDS} richtig.`),
        uniq.length ? [h('h3', {}, 'Noch einmal ansehen'), ...uniq.map((v) => conjTable(v))] : h('p', { class: 'muted' }, '¡Perfecto!')),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', onclick: () => { n = 0; ok = 0; wrong.length = 0; next(); } }, 'Noch eine Runde'),
        h('a', { class: 'btn', href: '#/verbs' }, 'Zur Liste')));
  };
  next();
}

