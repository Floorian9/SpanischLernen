// Diktat (#/diktat): Wort oder Satz hören → auf Spanisch aufschreiben. Kein SRS; Zeit zählt fürs Tagesziel (Log "#diktat").
// Einstellung kv "diktat" {m: 'w'|'s'}. Prüfung: Groß-/Kleinschreibung und Satzzeichen egal; nur Akzente falsch = „fast richtig“
// (ñ zählt als eigener Buchstabe). Inhalte: gelernte Karten zuerst, aufgefüllt aus den ersten Inhalten.
import { h, es, toast } from '../ui.js';
import { getAll, kvGet, kvSet } from '../db.js';
import { loadAll, item, splitId } from '../content.js';
import { activity } from '../plan.js';
import { speak, stop as stopTts } from '../tts.js';
import { norm } from '../es.js';
import { NEW } from '../srs.js';
import { shuffle } from '../lesson.js';

const COUNT = 10;
const MAXLEN = { w: 25, s: 60 };
const CHARS = ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'];
const clean = (s) => String(s || '').toLowerCase().replace(/[¿¡?!.,;:"'«»()…]/g, ' ').replace(/\s+/g, ' ').trim();

/** Levenshtein-Ausrichtung → je Zeichen von a: true = passt */
function marks(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const out = new Array(a.length).fill(false);
  let i = a.length, j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1] && d[i][j] === d[i - 1][j - 1]) { out[i - 1] = true; i--; j--; }
    else if (d[i][j] === d[i - 1][j - 1] + 1) { i--; j--; }
    else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  return { ok: out, dist: d[a.length][b.length] };
}

/** Übungsliste für Modus w (Wörter) oder s (Sätze) */
async function pool(m) {
  const packs = await loadAll(['vocab', 'dialog']);
  const cards = await getAll('cards');
  const seen = new Set();
  const out = [];
  const add = (text, de) => {
    if (out.length >= COUNT || !text || seen.has(text) || text.length > MAXLEN[m]) return;
    seen.add(text);
    out.push({ es: text, de });
  };
  const take = (it) => {
    if (!it) return;
    if (m === 'w') { if (it.ty === 'vocab' && !it.t?.startsWith('satz')) add(it.es, it.de); return; }
    if (it.ty === 'line' || (it.ty === 'vocab' && it.t?.startsWith('satz'))) add(it.es, it.de);
    else if (it.ty === 'vocab' && it.ex) add(it.ex, it.exDe);
  };
  for (const c of shuffle(cards.filter((c) => c.st && c.st !== NEW && /:[hsl]$/.test(c.id)))) take(item(splitId(c.id)[0]));
  const learned = out.length;
  const rest = [];
  for (const { items } of packs) for (const it of items) {
    if (rest.length >= 60) break;
    if (it.ty === 'vocab' && (m === 'w' ? !it.t?.startsWith('satz') : it.t?.startsWith('satz'))) rest.push(it);
  }
  for (const it of shuffle(rest)) take(it);
  return { list: shuffle(out), learned };
}

export async function render(root) {
  const cfg = await kvGet('diktat', { m: 'w' });
  const act = activity('diktat');
  const flush = () => act.flush().then((r) => { if (r) toast('🎉 Tagesziel erreicht!'); }).catch(() => {});
  const onVis = () => { if (document.hidden) flush(); };
  const onLeave = () => { window.removeEventListener('hashchange', onLeave); document.removeEventListener('visibilitychange', onVis); flush(); };
  window.addEventListener('hashchange', onLeave);
  document.addEventListener('visibilitychange', onVis);

  const modeBox = h('div', {});
  const head = h('div', { class: 'rv-head' }, h('b', {}, 'Diktat'), h('span', { class: 'muted' }));
  const stage = h('div', {});
  root.append(modeBox, head, stage);

  const drawModes = () => modeBox.replaceChildren(h('div', { class: 'row-btns dk-seg' },
    [['w', 'Wörter'], ['s', 'Sätze']].map(([v, t]) => h('button', { class: 'btn', 'aria-pressed': String(v === cfg.m),
      onclick: () => { cfg.m = v; kvSet('diktat', cfg); start(); } }, t))));

  let list = [], i = 0, stats = { n: 0, ok: 0, acc: 0 }, info = '';

  async function start() {
    stopTts();
    drawModes();
    const p = await pool(cfg.m);
    list = p.list; i = 0; stats = { n: 0, ok: 0, acc: 0 };
    info = p.learned < list.length ? `${p.learned} aus deinen Karten, ${list.length - p.learned} neu` : '';
    show();
  }

  function show() {
    if (!list.length) { stage.replaceChildren(h('div', { class: 'card muted' }, 'Keine passenden Inhalte gefunden.')); return; }
    if (i >= list.length) return summary();
    let done = false;
    const x = list[i];
    head.lastChild.textContent = `${i + 1} / ${list.length} · ${stats.ok} richtig`;
    const input = h('input', { type: 'text', lang: 'es', class: 'dk-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      'aria-label': 'Antwort auf Spanisch', placeholder: cfg.m === 's' ? 'Satz schreiben …' : 'Wort schreiben (mit Artikel) …',
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); check(false); } }, oninput: () => { act.tick(); checkBtn.disabled = !input.value.trim(); } });
    const insert = (ch) => {
      act.tick();
      const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? s;
      input.value = input.value.slice(0, s) + ch + input.value.slice(e);
      input.focus();
      input.setSelectionRange(s + ch.length, s + ch.length);
      checkBtn.disabled = false;
    };
    const keys = h('div', { class: 'dk-keys' }, CHARS.map((c) =>
      h('button', { class: 'btn sm', lang: 'es', onmousedown: (e) => e.preventDefault(), onclick: () => insert(c) }, c)));
    const checkBtn = h('button', { class: 'btn primary', disabled: true, onclick: () => check(false) }, 'Prüfen');
    const fb = h('div', {});

    function check(give) {
      if (done) return;
      done = true;
      act.tick();
      stopTts();
      const a = clean(input.value), t = clean(x.es);
      const res = give || !a ? 'give' : a === t ? 'ok' : norm(a) === norm(t) ? 'accent' : 'bad';
      stats.n++;
      if (res === 'ok') stats.ok++;
      if (res === 'accent') stats.acc++;
      head.lastChild.textContent = `${i + 1} / ${list.length} · ${stats.ok} richtig`;
      input.disabled = true; checkBtn.disabled = true;
      keys.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      const mk = marks([...a], [...t]);
      const yours = a && res !== 'ok' ? h('p', { class: 'center dk-yours', lang: 'es' }, h('span', { class: 'muted small' }, 'Deine Antwort: '),
        [...a].map((c, k) => h('span', { class: mk.ok[k] ? '' : 'dk-bad' }, c))) : null;
      const msg = { ok: '✓ Richtig', accent: '≈ Fast richtig – achte auf die Akzente', give: 'Lösung', bad: `✗ ${mk.dist} Abweichung${mk.dist === 1 ? '' : 'en'}` }[res];
      fb.replaceChildren(...[
        h('p', { class: 'center ' + (res === 'ok' ? 'good' : 'warn') }, msg),
        yours,
        h('div', { class: 'card center' },
          es(x.es, 'es big'),
          h('p', { class: 'muted' }, x.de),
          h('div', { class: 'audio' },
            h('button', { class: 'btn icon', 'aria-label': 'Anhören', onclick: () => { act.tick(); speak(x.es); } }, '🔊'),
            h('button', { class: 'btn icon', 'aria-label': 'Langsam anhören', onclick: () => { act.tick(); speak(x.es, { rate: 0.75 }); } }, '🐢'))),
        h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', onclick: () => { i++; if (stats.n % 5 === 0) flush(); show(); } },
          i === list.length - 1 ? 'Ergebnis ›' : 'Weiter ›'))].filter(Boolean));
      fb.querySelector('.btn.primary').focus();
    }

    stage.replaceChildren(h('div', { class: 'card center' },
      h('p', { class: 'muted' }, cfg.m === 's' ? 'Hör den Satz und schreib ihn auf.' : 'Hör das Wort und schreib es auf.'),
      h('div', { class: 'audio' },
        h('button', { class: 'btn icon', 'aria-label': 'Nochmal hören', onclick: () => { act.tick(); speak(x.es); } }, '🔊'),
        h('button', { class: 'btn icon', 'aria-label': 'Langsam hören', onclick: () => { act.tick(); speak(x.es, { rate: 0.75 }); } }, '🐢')),
      input, keys,
      h('div', { class: 'row-btns' }, checkBtn, h('button', { class: 'btn', onclick: () => check(true) }, 'Weiß nicht')),
      fb),
      i === 0 && info ? h('p', { class: 'muted small center' }, info) : '');
    input.focus();
    speak(x.es);
  }

  function summary() {
    flush();
    head.lastChild.textContent = '';
    stage.replaceChildren(h('div', { class: 'card center' },
      h('p', { class: 'big-num' }, `${stats.ok} / ${stats.n}`),
      h('p', { class: 'muted' }, stats.ok === stats.n ? '¡Perfecto!' : 'richtig geschrieben' + (stats.acc ? ` · ${stats.acc} nur Akzente falsch` : '')),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', onclick: () => start() }, 'Neue Runde'),
        h('a', { class: 'btn', href: '#/home' }, 'Fertig'))));
  }

  await start();
}
