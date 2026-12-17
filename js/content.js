// Inhalte laden (data/index.json + Pakete) und Inhalts-IDs auflösen.
// Pakettypen (ty): vocab, verb, grammar, dialog, drill. Reihenfolge in index.json = Lernreihenfolge.

const FIELDS = {
  vocab: ['id', 'es', 'de', 't', 'r', 'ex', 'exDe', 'u'],
};
/** Kartentyp, mit dem neue Inhalte starten */
export const NEW_TYPE = { vocab: 'h', verb: 'c', drill: 's' };

let idxP = null;
const packs = new Map();
const items = new Map();

export function index() {
  idxP ??= fetch('data/index.json').then((r) => r.json()).then((j) => {
    for (const p of j.p || []) p.ty = p.ty === 'drills' ? 'drill' : p.ty === 'dialogs' ? 'dialog' : p.ty;
    return j;
  });
  return idxP;
}

export function loadPack(p) {
  if (!packs.has(p.id)) {
    packs.set(p.id, fetch('data/' + p.f).then((r) => r.json()).then((j) => {
      const fields = j.f || FIELDS[p.ty];
      const rows = Array.isArray(j) ? j : j.d || [];
      const list = rows.map((row) => {
        const it = Array.isArray(row) ? Object.fromEntries(fields.map((f, i) => [f, row[i]])) : { ...row };
        it.ty = p.ty; it.pack = p.id;
        items.set(it.id, it);
        return it;
      });
      return list;
    }).catch((e) => { packs.delete(p.id); throw e; }));
  }
  return packs.get(p.id);
}

/** Lädt alle Pakete (optional nur bestimmte Typen); Ergebnis: [{p, items}] in Lernreihenfolge */
export async function loadAll(types) {
  const idx = await index();
  const ps = (idx.p || []).filter((p) => !types || types.includes(p.ty));
  const res = await Promise.allSettled(ps.map(loadPack));
  return ps.map((p, i) => ({ p, items: res[i].status === 'fulfilled' ? res[i].value : [] }));
}

/** Inhalt zur ID. Dialogzeilen: "d001.1" → {ty:'line', es, de, dialog}. Vorher loadAll() aufrufen. */
export function item(id) {
  if (items.has(id)) return items.get(id);
  const m = id.match(/^(.+)\.(\d+)$/);
  const d = m && items.get(m[1]);
  if (d?.l?.[+m[2]]) {
    const [role, es, de] = d.l[+m[2]];
    return { id, ty: 'line', role, es, de, dialog: d, u: d.u };
  }
  return null;
}

export const allItems = () => [...items.values()];

/** Karten-ID → [Inhalts-ID, Typ] */
export const splitId = (cid) => { const i = cid.lastIndexOf(':'); return [cid.slice(0, i), cid.slice(i + 1)]; };
