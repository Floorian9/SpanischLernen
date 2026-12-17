// Antwort-Drill (#/drill): typische Fragen aus Alltagssituationen hören und laut antworten.
// Liste nach Situation (Antworten ansehen, Karte anlegen), freier Trainer #/drill/train[/<situation>] ohne SRS.
// Trainingszeit zählt fürs Tagesziel (Log "drill"). Drill-Karten (Typ s) kommen außerdem bei den neuen Karten.
import { h, es, prefs } from '../ui.js';
import { loadAll, NEW_TYPE } from '../content.js';
import { addCards, activity } from '../plan.js';
import { speak } from '../tts.js';
import { canListen, micPanel } from '../speech.js';
import { cardMap, stateOf } from './vocab.js';

const ROUNDS = 8;
export const SITS = {
  bar: 'Café & Bar', restaurant: 'Restaurant', laden: 'Einkaufen', hotel: 'Hotel',
  weg: 'Unterwegs', bahn: 'Bahn & Taxi', salud: 'Apotheke & Arzt', charla: 'Smalltalk',
};
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sitName = (s) => SITS[s] || s;

const answers = (d) => (d.a || []).map((a, i) => h('div', { class: 'rv-exline' },
  h('div', {}, es(a), d.aDe?.[i] ? h('small', { class: 'muted' }, d.aDe[i]) : null),
  h('button', { class: 'btn icon sm', 'aria-label': 'Antwort anhören', onclick: () => speak(a) }, '🔊')));

export async function render(root, args = []) {
  const drills = (await loadAll(['drill'])).flatMap(({ items }) => items);
  const cards = await cardMap();
  root.append(h('h2', {}, 'Antwort-Drill'));
  if (!drills.length) { root.append(h('div', { class: 'card muted' }, 'Noch keine Drill-Pakete vorhanden.')); return; }
  if (args[0] === 'train') return train(root, drills, args[1] || '');

  const sits = [...new Set(drills.map((d) => d.s))];
  root.append(
    h('div', { class: 'card' },
      h('p', { class: 'muted small', style: 'margin-top:0' },
        `Du hörst eine Frage, wie sie dir in Spanien gestellt wird, und antwortest laut. ${ROUNDS} Fragen – ohne Einfluss auf die Karten. Drill-Karten kommen außerdem automatisch bei den neuen Karten.`),
      h('a', { class: 'btn primary wide', href: '#/drill/train' }, 'Alle Situationen üben')));

  const cardId = (d) => d.id + ':' + NEW_TYPE.drill;
  const row = (d) => {
    const card = cards.get(cardId(d));
    const stt = stateOf(card);
    const body = h('div', { class: 'vbody' });
    const det = h('details', { class: 'vrow' },
      h('summary', { class: 'step' },
        h('span', { class: 'grow' }, es(d.p, 'es sm'), h('small', { class: 'muted' }, d.pDe)),
        h('span', { class: 'badge' + (stt.key === 'sicher' ? ' new' : '') }, stt.key === 'none' ? '–' : stt.label)),
      body);
    det.addEventListener('toggle', () => {
      if (!det.open || body.childElementCount) return;
      body.append(...[
        h('div', { class: 'rv-exline' }, h('b', {}, 'Frage'),
          h('button', { class: 'btn icon sm', 'aria-label': 'Frage anhören', onclick: () => speak(d.p) }, '🔊')),
        h('h3', {}, 'Mögliche Antworten'),
        ...answers(d),
        d.u ? h('p', { class: 'warn small' }, '⚠ Eintrag unsicher – bitte gegenprüfen.') : null,
        card ? null : h('button', { class: 'btn', onclick: async (e) => {
          const id = cardId(d);
          await addCards([id]);
          cards.set(id, { id, st: 0 });
          e.target.replaceWith(h('span', { class: 'muted small' }, '✓ Karte angelegt – kommt bei den neuen Karten.'));
        } }, 'Als Karte anlegen')].filter(Boolean));
    });
    return det;
  };

  for (const s of sits) {
    const list = drills.filter((d) => d.s === s);
    root.append(
      h('div', { class: 'row', style: 'margin-top:16px' }, h('h3', { style: 'margin:0' }, sitName(s)),
        h('a', { class: 'btn sm', href: '#/drill/train/' + s }, 'Üben')),
      h('div', { class: 'card steps' }, list.map(row)));
  }
}

// ---------- Freier Trainer ----------
function train(root, drills, s) {
  let pool = drills.filter((d) => !s || d.s === s);
  if (!pool.length) pool = drills;
  const list = shuffle([...pool]).slice(0, ROUNDS);
  const mic = canListen() && prefs.speech !== 'off';
  const act = activity('drill');
  const head = h('div', { class: 'rv-head' });
  const body = h('div', {});
  root.append(head, body);
  let n = 0, ok = 0;

  const next = () => {
    if (n >= list.length) return end();
    act.tick();
    const d = list[n];
    head.replaceChildren(h('b', {}, s ? sitName(s) : 'Alle Situationen'), h('span', { class: 'muted' }, `${n + 1} / ${list.length}`));
    let shown = false, scored = false;
    const back = h('div', { class: 'rv-back', hidden: true });
    const nextBtn = h('button', { class: 'btn primary', onclick: () => { act.tick(); n++; next(); } }, n + 1 >= list.length ? 'Fertig' : 'Weiter');
    const showBtn = h('button', { class: 'btn primary', onclick: () => open() }, 'Antworten zeigen');
    const open = (res) => {
      if (shown) return;
      shown = true;
      act.tick();
      back.replaceChildren(h('p', { class: 'center' }, es(d.p)), h('p', { class: 'muted center' }, d.pDe),
        h('h3', {}, 'Mögliche Antworten'), ...answers(d));
      back.hidden = false;
      showBtn.replaceWith(nextBtn);
      speak(res?.target || d.a[0]);
      setTimeout(() => nextBtn.focus(), 0);
    };
    const hint = h('button', { class: 'btn ghost', onclick: () => hint.replaceWith(h('div', { class: 'center' }, es(d.p))) }, 'Frage zeigen');
    const panel = mic ? micPanel(d.a, {
      onResult: (res) => { act.tick(); if (!scored) { scored = true; if (res.score >= 0.7) ok++; } open(res); },
    }) : null;
    body.replaceChildren(
      h('div', { class: 'card rv-card' },
        h('div', { class: 'audio' },
          h('button', { class: 'btn icon', 'aria-label': 'Frage anhören', onclick: () => { act.tick(); speak(d.p); } }, '🔊'),
          h('button', { class: 'btn icon', 'aria-label': 'Langsam anhören', onclick: () => { act.tick(); speak(d.p, { rate: 0.75 }); } }, '🐢')),
        h('p', { class: 'muted center' }, 'Antworte laut auf Spanisch.'),
        h('div', { class: 'center' }, hint),
        panel ? panel.el : null,
        back),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn ghost', onclick: async () => { await act.flush(); location.hash = '#/drill'; } }, 'Beenden'),
        showBtn));
    setTimeout(() => speak(d.p), 150);
  };

  const end = async () => {
    const reached = await act.flush();
    head.replaceChildren();
    body.replaceChildren(
      h('h2', {}, reached ? '🎉 Tagesziel erreicht!' : 'Fertig'),
      h('div', { class: 'card' }, h('p', {}, mic ? `${ok} von ${list.length} Antworten gut verstanden.` : `${list.length} Fragen geübt.`)),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', onclick: () => { shuffle(list); n = 0; ok = 0; next(); } }, 'Noch eine Runde'),
        h('a', { class: 'btn', href: '#/drill' }, 'Zur Liste')));
  };
  next();
}
