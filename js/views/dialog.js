// Dialoge (#/dialog, #/dialog/<id>): Mission in 4 Schritten – Hören, Lesen (+ Satz → Karte), Shadowing, Rollenspiel (du sprichst B).
// Dialog: {id, s, t, r: {A: Name, B: 'du'}, k?: Kultur, l: [[Rolle, es, de]], n?: [Merke], c?: [[Zeile, Hinweis]], u}
import { h, es, prefs, toast } from '../ui.js';
import { loadAll } from '../content.js';
import { get } from '../db.js';
import { addCards } from '../plan.js';
import { speak, stop as stopTts } from '../tts.js';
import { canListen, micPanel, abortListen } from '../speech.js';
import { shadowLine } from './shadow.js';
import { lessons, lessonTimer, finishLesson } from '../lesson.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function all() {
  const out = [];
  for (const { items } of await loadAll(['dialog'])) out.push(...items);
  return out;
}

async function list(root) {
  const ds = await all();
  const done = await lessons();
  root.append(h('h2', {}, 'Dialoge'),
    h('p', { class: 'muted small' }, 'Alltagssituationen: hören, lesen, nachsprechen, dann selbst die Rolle spielen. Ein Dialog pro Tag hakt die Mini-Lektion ab.'));
  if (!ds.length) { root.append(h('div', { class: 'card muted' }, 'Noch keine Dialoge vorhanden.')); return; }
  const next = ds.find((d) => !done[d.id]);
  if (next) root.append(h('a', { class: 'card step warn-card', href: '#/dialog/' + next.id },
    h('span', { class: 'grow' }, h('small', { class: 'muted' }, 'Nächster Dialog'), h('b', {}, next.t)), h('span', { class: 'muted' }, '›')));
  root.append(h('div', { class: 'card steps' }, ds.map((d, i) =>
    h('a', { class: 'step', href: '#/dialog/' + d.id },
      h('span', { class: 'chk' + (done[d.id] ? ' on' : ''), 'aria-hidden': 'true' }, done[d.id] ? '✓' : String(i + 1)),
      h('span', { class: 'grow' }, h('b', {}, d.t), h('small', { class: 'muted' }, `mit ${d.r?.A || 'A'} · ${d.l.length} Sätze`)),
      h('span', { class: 'muted' }, '›')))));
}

async function mission(root, d, ds) {
  const act = lessonTimer();
  const me = Object.keys(d.r || {}).find((k) => d.r[k] === 'du') || 'B';
  const who = (role) => (role === me ? 'Du' : d.r?.[role] || role);
  const box = h('div', {});
  let cleanup = () => {};
  let run = 0;

  // ---- 1 Hören ----
  function hear() {
    const lines = h('div', { class: 'card' }, d.l.map(([role]) =>
      h('div', { class: 'rv-exline', style: 'padding:6px 0' }, h('span', { class: 'badge' + (role === me ? ' new' : '') }, who(role)), h('span', { class: 'grow muted' }, '…'))));
    const btn = h('button', { class: 'btn primary wide', onclick: play }, '▶ Dialog anhören');
    let playing = false;
    async function play() {
      act.tick();
      if (playing) { playing = false; run++; stopTts(); btn.textContent = '▶ Dialog anhören'; return; }
      playing = true; const my = ++run;
      btn.textContent = '⏹ Stopp';
      for (let i = 0; i < d.l.length && my === run; i++) {
        const row = lines.children[i];
        row.style.background = 'var(--line)';
        await speak(d.l[i][1]);
        row.style.background = '';
        if (my === run) await sleep(500);
      }
      if (my === run) { playing = false; btn.textContent = '▶ Nochmal anhören'; }
    }
    cleanup = () => { run++; stopTts(); };
    box.replaceChildren(h('p', { class: 'muted' }, 'Erst nur zuhören – ohne Text. Worum geht es?'), lines, btn,
      h('p', { class: 'muted small center' }, 'Tipp: Zwei-, dreimal hören, dann „Lesen“.'));
  }

  // ---- 2 Lesen + Satz → Karte ----
  async function read() {
    const have = new Set();
    for (let i = 0; i < d.l.length; i++) if (await get('cards', `${d.id}.${i}:h`)) have.add(i);
    const cmt = new Map(d.c || []);
    const rows = d.l.map(([role, text, de], i) => {
      const add = h('button', { class: 'btn icon sm', 'aria-label': 'Satz als Karte lernen', title: 'Als Karte lernen', onclick: async () => {
        act.tick();
        const n = await addCards([`${d.id}.${i}:h`, `${d.id}.${i}:s`]);
        add.textContent = '✓'; add.disabled = true;
        toast(n ? 'Karten angelegt (Hören + Sprechen)' : 'Karten waren schon vorhanden');
      } }, have.has(i) ? '✓' : '＋');
      add.disabled = have.has(i);
      return h('div', { class: 'card' },
        h('div', { class: 'rv-exline' },
          h('span', { class: 'badge' + (role === me ? ' new' : '') }, who(role)),
          h('span', {}, h('button', { class: 'btn icon sm', 'aria-label': 'Anhören', onclick: () => { act.tick(); speak(text); } }, '🔊'), add)),
        es(text),
        h('p', { class: 'muted small', style: 'margin:0' }, de),
        cmt.has(i) ? h('p', { class: 'small', style: 'margin:6px 0 0' }, '💬 ', cmt.get(i)) : null);
    });
    const addAll = h('button', { class: 'btn wide', onclick: async () => {
      act.tick();
      const ids = d.l.flatMap((_, i) => [`${d.id}.${i}:h`, `${d.id}.${i}:s`]);
      const n = await addCards(ids);
      rows.forEach((r) => { const b = r.querySelector('[title="Als Karte lernen"]'); b.textContent = '✓'; b.disabled = true; });
      addAll.disabled = true;
      toast(n ? `${n} Karten angelegt (Hören + Sprechen)` : 'Karten waren schon vorhanden');
    } }, '＋ Alle Sätze als Karten');
    addAll.disabled = have.size === d.l.length;
    box.replaceChildren(...[
      d.k ? h('div', { class: 'card' }, h('b', {}, 'Gut zu wissen: '), d.k) : null,
      ...rows,
      d.n?.length ? h('div', { class: 'card' }, h('b', {}, 'Merke'), h('ul', {}, d.n.map((n) => h('li', {}, n)))) : null,
      addAll,
      h('p', { class: 'muted small center' }, '＋ legt eine Hören- und eine Sprechen-Karte an (kommen bei „Üben“ als neue Karten).'),
      d.u ? h('p', { class: 'warn small' }, '⚠ Inhalt unsicher – bitte gegenprüfen.') : null].filter(Boolean));
    cleanup = () => stopTts();
  }

  // ---- 3 Shadowing ----
  function shadow() {
    let i = 0, line = null;
    const holder = h('div', {});
    const pos = h('span', { class: 'muted' });
    const prev = h('button', { class: 'btn', onclick: () => go(-1) }, '‹ Zurück');
    const next = h('button', { class: 'btn primary', onclick: () => go(1) }, 'Weiter ›');
    const show = () => {
      line?.dispose();
      const [role, text, de] = d.l[i];
      line = shadowLine(text, { de, onAct: act.tick });
      pos.textContent = `Satz ${i + 1} / ${d.l.length} · ${who(role)}`;
      prev.disabled = i === 0;
      next.disabled = i === d.l.length - 1;
      holder.replaceChildren(line.el);
    };
    const go = (n) => { act.tick(); i = Math.min(d.l.length - 1, Math.max(0, i + n)); show(); };
    show();
    cleanup = () => line?.dispose();
    box.replaceChildren(h('div', { class: 'rv-head' }, h('b', {}, 'Shadowing'), pos), holder, h('div', { class: 'row-btns' }, prev, next));
  }

  // ---- 4 Rollenspiel ----
  function play() {
    const my = ++run;
    let i = 0;
    const stage = h('div', {});
    const log = h('div', {});
    const alive = () => my === run;
    const logRow = (role, text, de) => log.append(h('div', { class: 'card' },
      h('span', { class: 'badge' + (role === me ? ' new' : '') }, who(role)), es(text), h('p', { class: 'muted small', style: 'margin:0' }, de)));

    async function next() {
      if (!alive()) return;
      act.tick();
      if (i >= d.l.length) return end();
      const [role, text, de] = d.l[i];
      i++;
      if (role !== me) {
        logRow(role, text, de);
        stage.replaceChildren(h('p', { class: 'muted center' }, '…'));
        await speak(text);
        if (alive()) { await sleep(300); next(); }
        return;
      }
      let shown = false;
      const target = h('div', { class: 'center' }, h('p', { class: 'de big' }, de), h('p', { class: 'muted small' }, 'Sag es auf Spanisch.'));
      const reveal = () => {
        if (shown) return;
        shown = true;
        target.replaceChildren(es(text, 'es big'), h('p', { class: 'muted center' }, de));
        hint.disabled = true;
      };
      const hint = h('button', { class: 'btn', onclick: () => { act.tick(); reveal(); } }, '👁 Text zeigen');
      const cont = h('button', { class: 'btn primary', onclick: () => { logRow(role, text, de); next(); } }, 'Weiter ›');
      const mic = canListen() && prefs.speech !== 'off' ? micPanel([text], { onResult: () => { act.tick(); reveal(); } }) : null;
      stage.replaceChildren(h('div', { class: 'card' }, h('span', { class: 'badge new' }, 'Du'), target,
        h('div', { class: 'row-btns' }, hint, h('button', { class: 'btn icon', 'aria-label': 'Vorbild anhören', onclick: () => { act.tick(); speak(text); } }, '🔊')),
        mic?.el, h('div', { class: 'row-btns' }, cont)));
      setTimeout(() => stage.scrollIntoView({ block: 'end', behavior: 'smooth' }), 0);
    }
    async function end() {
      const nxt = ds[ds.indexOf(d) + 1];
      stage.replaceChildren(h('div', { class: 'card center' }, h('p', { class: 'score good' }, '✓ Dialog geschafft'),
        h('p', { class: 'muted' }, 'Tipp: Wichtige Sätze unter „Lesen“ mit ＋ als Karten übernehmen.'),
        h('div', { class: 'row-btns' }, h('button', { class: 'btn', onclick: play }, 'Nochmal'),
          nxt ? h('a', { class: 'btn primary', href: '#/dialog/' + nxt.id }, 'Nächster Dialog') : h('a', { class: 'btn primary', href: '#/dialog' }, 'Zur Liste'))));
      try { await finishLesson(d.id, act); } catch (e) { console.error(e); toast('Speichern fehlgeschlagen: ' + e.message); }
    }
    cleanup = () => { run++; stopTts(); abortListen(); };
    box.replaceChildren(h('p', { class: 'muted' }, `Du sprichst deine Rolle, ${d.r?.[me === 'A' ? 'B' : 'A'] || 'die andere Person'} spricht die App.`), log, stage);
    next();
  }

  const TABS = [['Hören', hear], ['Lesen', read], ['Shadowing', shadow], ['Rollen', play]];
  const tabs = h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([name, fn], k) =>
    h('button', { class: 'tab', role: 'tab', 'aria-selected': k === 0 ? 'true' : 'false', onclick: async (e) => {
      cleanup(); abortListen(); act.tick();
      tabs.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', t === e.currentTarget ? 'true' : 'false'));
      await fn();
    } }, name)));
  root.append(h('p', {}, h('a', { href: '#/dialog' }, '‹ Dialoge')), h('h2', {}, d.t), tabs, box);
  const onLeave = () => { window.removeEventListener('hashchange', onLeave); cleanup(); act.flush().catch(() => {}); };
  window.addEventListener('hashchange', onLeave);
  hear();
}

export async function render(root, args = []) {
  if (!args[0]) return list(root);
  const ds = await all();
  let d = ds.find((x) => x.id === args[0]);
  if (args[0] === 'next') { const done = await lessons(); d = ds.find((x) => !done[x.id]) || ds[0]; }
  if (!d) { root.append(h('div', { class: 'card' }, 'Dialog nicht gefunden. ', h('a', { href: '#/dialog' }, 'Zur Liste'))); return; }
  return mission(root, d, ds);
}
