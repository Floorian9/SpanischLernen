// Tagesplan, Sitzungen, Streak, Statistik, Problemkarten.
// Tageswechsel um 4:00 Uhr. Log: {ts, id, g, ms, st} – st = Zustand vor der Bewertung.
// Reine Zeit-Einträge (Lektion, Shadowing): id beginnt mit "#", g = 0.
import { get, getAll, getRange, writeMany, kvGet, kvSet } from './db.js';
import { rate, NEW, REVIEW, LEARN, RELEARN, DAY } from './srs.js';
import { loadAll, item, NEW_TYPE, splitId } from './content.js';
import { prefs } from './ui.js';

const ROLL = 4;
const pad = (n) => String(n).padStart(2, '0');

export function dayStart(ts = Date.now()) {
  const d = new Date(ts - ROLL * 3600e3);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), ROLL).getTime();
}
export function dayEnd(ts = Date.now()) {
  const d = new Date(dayStart(ts));
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, ROLL).getTime();
}
export function dayKey(ts = Date.now()) {
  const d = new Date(dayStart(ts));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function shiftDay(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12).getTime());
}

/** Tagesziel aus prefs.goal ("min:20" | "cards:50") */
export function goal() {
  const [type, n] = String(prefs.goal || 'min:20').split(':');
  return { type: type === 'cards' ? 'cards' : 'min', n: Math.max(1, +n || 20) };
}

const contentOk = (c) => !!item(splitId(c.id)[0]);

// ---------- Heute ----------
export async function today() {
  const log = await getRange('log', 'ts', IDBKeyRange.lowerBound(dayStart()));
  let ms = 0, count = 0, newDone = 0;
  const kinds = {};   // Zeit-Einträge nach Art: {shadow: ms, lesson: ms, kana: ms}
  for (const e of log) {
    ms += e.ms || 0;
    if (e.g) { count++; if (e.st === NEW) newDone++; }
    else if (e.id?.[0] === '#') kinds[e.id.slice(1)] = (kinds[e.id.slice(1)] || 0) + (e.ms || 0);
  }
  return { ms, count, newDone, kinds };
}
export function goalFrac(t) {
  const g = goal();
  return Math.min(1, g.type === 'min' ? t.ms / 60000 / g.n : t.count / g.n);
}
async function markGoal() {
  if (goalFrac(await today()) < 1) return false;
  const days = await kvGet('goalDays', []);
  const k = dayKey();
  if (days.includes(k)) return false;
  days.push(k);
  await kvSet('goalDays', days);
  return true;
}
export async function streak() {
  const days = new Set(await kvGet('goalDays', []));
  const todayDone = days.has(dayKey());
  let k = todayDone ? dayKey() : shiftDay(dayKey(), -1);
  let cur = 0;
  while (days.has(k)) { cur++; k = shiftDay(k, -1); }
  let best = 0, run = 0, prev = null;
  for (const d of [...days].sort()) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { cur, best, todayDone };
}

/** Tagesflags für Mini-Lektion und Shadowing (Block 5/6 setzen sie) */
export async function flags() {
  const f = await kvGet('dayFlags', {});
  return f.k === dayKey() ? f : { k: dayKey() };
}
export async function setFlag(name) {
  const f = await flags();
  f[name] = 1;
  await kvSet('dayFlags', f);
}
/** Lernzeit außerhalb der Karten (Lektion, Shadowing) fürs Tagesziel */
export async function addTime(ms, kind) {
  await writeMany({ log: [{ ts: Date.now(), id: '#' + kind, g: 0, ms: Math.round(ms) }] });
  return markGoal();
}
/** Aktive Zeit in einer Ansicht messen: tick() bei jeder Aktion (Lücken > cap zählen nur cap), flush() schreibt ins Log. */
export function activity(kind, cap = 30000) {
  let last = Date.now(), acc = 0;
  const tick = () => { const n = Date.now(); acc += Math.min(n - last, cap); last = n; };
  return {
    tick,
    get ms() { return acc + Math.min(Date.now() - last, cap); },
    async flush() { tick(); const ms = acc; acc = 0; return ms >= 1000 ? addTime(ms, kind) : false; },
  };
}

// ---------- Karten auswählen ----------
export async function dueCards(now = Date.now()) {
  const cs = await getRange('cards', 'due', IDBKeyRange.upperBound(dayEnd(now), true));
  return cs.filter((c) => c.st && c.st !== NEW && !c.susp && contentOk(c)).sort((a, b) => a.due - b.due);
}

/** Neue Karten: zuerst angelegte (st 0), dann ungesehene Inhalte in Paketreihenfolge */
export async function newCards(limit) {
  if (limit <= 0) return [];
  await loadAll();
  const all = await getAll('cards');
  const have = new Set(all.map((c) => c.id));
  const out = all.filter((c) => (c.st || NEW) === NEW && !c.susp && contentOk(c))
    .sort((a, b) => (a.due || 0) - (b.due || 0)).slice(0, limit);
  // Ungesehene Inhalte je Strom in Paketreihenfolge; Verben und Drills bekommen einen festen Anteil, damit sie
  // nicht erst nach dem ganzen Wortschatz drankommen.
  const streams = { rest: [] };
  for (const [k] of SHARES) streams[k] = [];
  for (const { p, items } of await loadAll()) {
    const ty = NEW_TYPE[p.ty];
    if (!ty || p.off) continue;
    for (const it of items) {
      const id = `${it.id}:${ty}`;
      if (!have.has(id)) (streams[p.ty] || streams.rest).push(id);
    }
  }
  const free = limit - out.length;
  if (free <= 0) return out;
  const picks = SHARES.map(([k, share, minFree]) => {
    const n = Math.min(streams[k].length, Math.max(free >= minFree ? 1 : 0, Math.round(free * share)));
    return streams[k].splice(0, n);
  });
  let left = free - picks.reduce((n, x) => n + x.length, 0);
  const mixed = streams.rest.slice(0, left);
  left -= mixed.length;
  // Reicht der Rest nicht, mit Verben/Drills auffüllen
  picks.forEach((x, i) => { const more = streams[SHARES[i][0]].splice(0, Math.max(0, left)); x.push(...more); left -= more.length; });
  // Gleichmäßig einstreuen
  for (const pick of picks) {
    const step = pick.length ? (mixed.length + pick.length) / pick.length : 0;
    pick.forEach((id, i) => mixed.splice(Math.min(mixed.length, Math.floor(step * (i + 1)) - 1), 0, id));
  }
  for (const id of mixed) out.push({ id, st: NEW, reps: 0 });
  return out;
}
/** [Pakettyp, Anteil an neuen Karten, ab so vielen freien Plätzen mindestens 1] */
const SHARES = [['verb', 0.3, 3], ['drill', 0.15, 5]];

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Sitzung: daily = fällige + neue bis Tageslimit; more = 5 neue extra; leech = Problemkarten */
export async function session(mode = 'daily') {
  await loadAll();
  if (mode === 'leech') return shuffle((await getAll('cards')).filter((c) => c.leech && contentOk(c)));
  if (mode === 'more') return newCards(5);
  const t = await today();
  return [...await dueCards(), ...await newCards(prefs.newPerDay - t.newDone)];
}

/** Bewertung speichern. Liefert {card, reached} (reached = Tagesziel gerade erreicht). */
export async function rateCard(card, g, ms, now = Date.now()) {
  const n = rate(card, g, now, prefs.retention);
  const cards = [n];
  const [cid, ty] = splitId(card.id);
  // Wörter: ab Stabilität ≥ 7 Tagen kommt die Sprechkarte, ab ≥ 14 Tagen die Lesekarte dazu
  if (ty === 'h' && item(cid)?.ty === 'vocab') {
    for (const [min, t2] of [[7, 's'], [14, 'l']]) {
      if (n.s >= min && !(await get('cards', cid + ':' + t2))) cards.push({ id: cid + ':' + t2, st: NEW, reps: 0, due: now });
    }
  }
  await writeMany({ cards, log: [{ ts: now, id: card.id, g, ms: Math.round(ms), st: card.st || NEW }] });
  return { card: n, reached: await markGoal() };
}

/** Karten für Inhalte anlegen (z. B. Satz → Karte), vorhandene bleiben unverändert */
export async function addCards(ids) {
  const now = Date.now();
  const fresh = [];
  for (const id of ids) if (!(await get('cards', id))) fresh.push({ id, st: NEW, reps: 0, due: now });
  if (fresh.length) await writeMany({ cards: fresh });
  return fresh.length;
}

// ---------- Übersicht ----------
export async function dailyPlan() {
  await loadAll();
  const t = await today();
  const due = (await dueCards()).length;
  const newAvail = (await newCards(prefs.newPerDay - t.newDone)).length;
  const leeches = (await getAll('cards')).filter((c) => c.leech && contentOk(c)).length;
  return { t, due, newAvail, newDone: t.newDone, flags: await flags(), frac: goalFrac(t), goal: goal(), streak: await streak(), leeches };
}

// ---------- Statistik ----------
/** Letzte n Tage: [{k, ms, count, rev, ok}] – rev/ok = Wiederholungen und davon gewusst */
export async function history(n = 30) {
  const keys = [];
  for (let i = n - 1; i >= 0; i--) keys.push(shiftDay(dayKey(), -i));
  const [y, m, d] = keys[0].split('-').map(Number);
  const from = new Date(y, m - 1, d, ROLL).getTime();
  const map = Object.fromEntries(keys.map((k) => [k, { k, ms: 0, count: 0, rev: 0, ok: 0 }]));
  for (const e of await getRange('log', 'ts', IDBKeyRange.lowerBound(from))) {
    const x = map[dayKey(e.ts)];
    if (!x) continue;
    x.ms += e.ms || 0;
    if (!e.g) continue;
    x.count++;
    if (e.st === REVIEW) { x.rev++; if (e.g > 1) x.ok++; }
  }
  return keys.map((k) => map[k]);
}

/** Fällige Karten der nächsten n Tage (Index 0 = heute inkl. überfällig) */
export async function forecast(n = 7) {
  const out = new Array(n).fill(0);
  const t0 = dayStart();
  for (const c of await getAll('cards')) {
    if (!c.st || c.susp) continue;
    const i = Math.max(0, Math.round((dayStart(c.due) - t0) / DAY));
    if (i < n) out[i]++;
  }
  return out;
}

/** Kartenbestand nach Typ und Reife: {h:{neu,lern,jung,reif}, s:…, l:…}, words = bekannte Wörter */
export async function cardCounts() {
  await loadAll();
  const res = {};
  let words = 0;
  const leeches = [];
  for (const c of await getAll('cards')) {
    const [cid, ty] = splitId(c.id);
    const r = (res[ty] ??= { neu: 0, lern: 0, jung: 0, reif: 0 });
    const st = c.st || NEW;
    if (st === NEW) r.neu++;
    else if (st === LEARN || st === RELEARN) r.lern++;
    else if (c.s >= 21) r.reif++;
    else r.jung++;
    if (ty === 'h' && st === REVIEW && item(cid)?.ty === 'vocab') words++;
    if (c.leech && contentOk(c)) leeches.push(c);
  }
  return { byType: res, words, leeches };
}

// ---------- Anzeige-Kontext ----------
export async function refreshCtx() {}
