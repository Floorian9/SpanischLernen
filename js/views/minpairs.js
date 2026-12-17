// Minimalpaare (#/minpairs): ein Wort hören → A oder B wählen, danach optional nachsprechen. Kein SRS, Zeit zählt fürs
// Tagesziel (Log "#minpairs"). data/minpairs.json: [[A, B, deA, deB, Kategorie]].
// b/v klingt im Spanischen gleich → dort wird nicht nach Gehör, sondern nach Bedeutung die Schreibweise gewählt.
import { h, es, prefs, toast } from '../ui.js';
import { speak } from '../tts.js';
import { canListen, micPanel } from '../speech.js';
import { activity } from '../plan.js';
import { shuffle } from '../lesson.js';

const CAT = {
  rr: ['r / rr', 'Einfaches r (kurz getippt) gegen gerolltes rr.'],
  nn: ['n / ñ', 'ñ klingt wie „nj“ in „Champagner“.'],
  j: ['j / g / y', 'j (und g vor e/i) ist ein raues „ch“ wie in „Bach“; y und ll wie deutsches „j“.'],
  zs: ['z, c / s', 'In Spanien: z und c (vor e/i) wie englisches „th“, s wie scharfes s. In Lateinamerika klingen beide gleich.'],
  bv: ['b / v (gleicher Klang)', 'b und v klingen gleich. Welche Schreibweise passt zur Bedeutung?'],
};
const SAME = new Set(['bv']);

export async function render(root) {
  let pairs = [];
  try { pairs = await (await fetch('data/minpairs.json')).json(); } catch {}
  if (!Array.isArray(pairs)) pairs = pairs.d || [];
  root.append(h('h2', {}, 'Minimalpaare'));
  if (!pairs.length) { root.append(h('div', { class: 'card muted' }, 'Noch keine Minimalpaare vorhanden (data/minpairs.json).')); return; }

  const act = activity('minpairs');
  const cats = [...new Set(pairs.map((p) => p[4]))];
  let cat = '', stats = { n: 0, ok: 0 }, queue = [];
  const sel = h('select', { 'aria-label': 'Laute', onchange: () => { cat = sel.value; queue = []; next(); } },
    h('option', { value: '' }, 'Alle Laute'), cats.map((c) => h('option', { value: c }, CAT[c]?.[0] || c)));
  const score = h('span', { class: 'muted' });
  const stage = h('div', {});

  const flush = () => act.flush().then((r) => { if (r) toast('🎉 Tagesziel erreicht!'); }).catch(() => {});
  const onLeave = () => { window.removeEventListener('hashchange', onLeave); flush(); };
  window.addEventListener('hashchange', onLeave);

  function next() {
    act.tick();
    if (!queue.length) queue = shuffle(pairs.filter((p) => !cat || p[4] === cat));
    const p = queue.pop();
    const same = SAME.has(p[4]);
    const side = Math.random() < 0.5 ? 0 : 1;
    const word = p[side];
    score.textContent = `${stats.ok} / ${stats.n} richtig`;
    const fb = h('div', {});
    const opts = [0, 1].map((k) => h('button', { class: 'opt', onclick: () => answer(k) },
      es(p[k]), same ? null : h('small', { class: 'muted', style: 'display:block' }, p[k + 2])));
    const play = (rate) => { act.tick(); speak(word, rate ? { rate } : undefined); };

    function answer(k) {
      act.tick();
      const ok = k === side;
      stats.n++; if (ok) stats.ok++;
      score.textContent = `${stats.ok} / ${stats.n} richtig`;
      opts.forEach((b, i) => {
        b.disabled = true;
        if (i === side) b.classList.add('ok');
        if (same) b.append(h('small', { class: 'muted', style: 'display:block' }, p[i + 2]));
      });
      if (!ok) opts[k].classList.add('bad');
      const mic = canListen() && prefs.speech !== 'off' ? micPanel([word], { onResult: () => act.tick() }) : null;
      fb.replaceChildren(
        h('p', { class: 'center ' + (ok ? 'good' : 'warn') }, ok ? '✓ Richtig' : `✗ Richtig ist: ${word} (${p[side + 2]})`),
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn', onclick: async () => { act.tick(); await speak(p[0]); await speak(p[1]); } }, '🔊 A, dann B'),
          h('button', { class: 'btn', onclick: () => play(0.75) }, '🐢 Langsam')),
        mic ? h('details', {}, h('summary', {}, 'Nachsprechen'), mic.el) : null,
        h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', onclick: () => { if (stats.n % 10 === 0) flush(); next(); } }, 'Weiter ›')));
      setTimeout(() => fb.querySelector('.btn.primary')?.focus(), 0);
    }

    stage.replaceChildren(h('div', { class: 'card center' },
      h('p', { class: 'muted' }, same ? h('span', {}, 'Welches Wort bedeutet ', h('b', {}, `„${p[side + 2]}“`), '?') : 'Welches Wort hörst du?'),
      h('div', { class: 'audio' },
        h('button', { class: 'btn icon', 'aria-label': 'Nochmal hören', onclick: () => play() }, '🔊'),
        h('button', { class: 'btn icon', 'aria-label': 'Langsam hören', onclick: () => play(0.75) }, '🐢')),
      h('div', { class: 'opts' }, opts),
      CAT[p[4]] ? h('p', { class: 'muted small' }, CAT[p[4]][1]) : null,
      fb));
    speak(word);
  }

  root.append(h('div', { class: 'row' }, sel, score), stage);
  next();
}
