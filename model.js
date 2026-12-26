// Pure data model: no DOM and no network, so it can be tested with `node --test`.
//
// The whole plan is one state object: {meta, initial, g: guests, t: tables}. The hall map and the
// guest sheet both render from it and both change it, which is what keeps them in step.
// Every edit is stored as a patch of single fields, so two people editing different things at the
// same time do not overwrite each other.

export const META = { title: 200, name: 60, sub: 100, verse: 200, bye: 100, when: 100, heb: 100, time: 100, where: 200, map: 500, notes: 3000, link: 300, art: 90, k0: 40, k1: 40, k2: 40 };
/** The part of the event details that guests see on their RSVP page. `art` is the id of a database record holding the portrait. */
export const INVITATION = ['title', 'name', 'sub', 'verse', 'bye', 'when', 'heb', 'time', 'where', 'art'];
export const GROUPS = ['משפחה', 'חברי המשפחה', 'חברות'];
export const MAX_GUESTS = 170;
const ID = /^[a-z0-9_-]{16,90}$/i;
export const validId = v => typeof v === 'string' && ID.test(v);
export const randomId = prefix =>
  prefix + '-' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

const text = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const int = (v, min, max, fallback) => (Number.isSafeInteger(v) ? Math.min(max, Math.max(min, v)) : fallback);
const STATUS = ['yes', 'no', 'maybe'];

/** Seats a guest record really needs: the confirmed number once they answered, the invited number until then. */
export const seats = g => (g.rs === 'no' ? 0 : g.rs === 'yes' ? g.rc : g.s);

export function defaultTables() {
  return Array.from({ length: 10 }, (_, i) => ({
    id: i + 1, n: 'שולחן ' + (i + 1), k: i < 7 ? 0 : i < 9 ? 1 : 2, c: i === 9 ? 28 : i === 7 ? 12 : 10,
    x: i === 9 ? 120 : 716 - (i % 3) * 205, y: i === 9 ? 318 : 163 + Math.floor(i / 3) * 162, r: i === 9 ? 'long' : 'wide'
  }));
}

export function emptyState() {
  return { meta: { title: '', name: '', sub: '', verse: '', bye: '', when: '', heb: '', time: '', where: '', map: '', notes: '', link: '', art: '', k0: GROUPS[0], k1: GROUPS[1], k2: GROUPS[2] }, initial: '', g: [], t: defaultTables() };
}

/**
 * Database records to state. Everything is checked here, because an RSVP record can be written by
 * anyone holding that family's link and its content ends up in the organiser's page.
 */
export function fromDb(plan, replies = {}) {
  const meta = {};
  for (const [k, max] of Object.entries(META)) meta[k] = text(plan?.meta?.[k], max);
  GROUPS.forEach((n, i) => { meta['k' + i] ||= n; });
  const t = [], g = [];
  for (const [key, v] of Object.entries(plan?.t || {})) {
    const id = +key.slice(1);
    if (!/^t\d+$/.test(key) || !id || typeof v?.n !== 'string') continue;
    t.push({
      id, n: text(v.n, 80), k: int(v.k, 0, 2, 0), c: int(v.c, 2, 32, 8), r: ['wide', 'long', 'round'].includes(v.r) ? v.r : 'wide',
      x: Number.isFinite(v.x) ? v.x : 260, y: Number.isFinite(v.y) ? v.y : 231
    });
  }
  const tables = new Set(t.map(a => a.id));
  for (const [key, v] of Object.entries(plan?.g || {})) {
    const id = +key.slice(1);
    // A record without a name is the remains of a guest deleted on another device mid-edit.
    if (!/^g\d+$/.test(key) || typeof v?.n !== 'string' || !validId(v.rk)) continue;
    const s = int(v.s, 1, MAX_GUESTS, 1), r = replies[v.rk] || {};
    g.push({
      id, n: text(v.n, 80), s, k: int(v.k, 0, 2, 0), note: text(v.note, 300), t: tables.has(v.t) ? v.t : 0, rk: v.rk, p: /^\d+:\d+(,\d+)*$/.test(v.p) && v.p.length < 200 ? v.p : '',
      rs: STATUS.includes(r.status) ? r.status : '', rc: int(r.count, 1, MAX_GUESTS, s), rm: text(r.msg, 300), ra: int(r.at, 0, 1e14, 0)
    });
  }
  const order = (a, b) => a.id - b.id;
  return { meta, initial: text(plan?.initial, 100000), g: g.sort(order), t: t.sort(order) };
}

/** State to a flat {path: value} map, paths relative to the shared root. */
export function flatten(state, planId) {
  const out = { [`${planId}/kind`]: 'seating' };
  for (const k of Object.keys(META)) out[`${planId}/meta/${k}`] = state.meta[k];
  if (state.initial) out[`${planId}/initial`] = state.initial;
  for (const t of state.t) for (const k of ['n', 'k', 'c', 'x', 'y', 'r']) out[`${planId}/t/t${t.id}/${k}`] = t[k];
  for (const g of state.g) {
    for (const k of ['n', 's', 'k', 'note', 't', 'rk']) out[`${planId}/g/g${g.id}/${k}`] = g[k];
    if (g.p) out[`${planId}/g/g${g.id}/p`] = g.p;
    // The family's own record: all that their personal link can read.
    const r = g.rk + '/';
    Object.assign(out, { [r + 'n']: g.n, [r + 's']: g.s });
    for (const k of INVITATION) out[r + k] = state.meta[k];
    if (g.rs) Object.assign(out, { [r + 'status']: g.rs, [r + 'count']: g.rc, [r + 'msg']: g.rm, [r + 'at']: g.ra });
  }
  return out;
}

/** What to write to get from one flat map to the other, and what to write to get back. */
export function diff(before, after) {
  const redo = {}, undo = {};
  for (const p of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[p] ?? null, b = after[p] ?? null;
    if (a !== b) { undo[p] = a; redo[p] = b; }
  }
  return { undo, redo, empty: !Object.keys(redo).length };
}

/**
 * Checks a backup file and turns it into a state. Files saved by the original single-file version
 * have no RSVP data, so records that still exist here keep their link and their answer.
 */
export function fromBackup(d, current) {
  const ok = a => Array.isArray(a) && a.length < 2000 && new Set(a.map(o => o?.id)).size === a.length &&
    a.every(o => Number.isSafeInteger(o?.id) && o.id >= 0 && typeof o.n === 'string' && [0, 1, 2].includes(o.k));
  if (!d || !ok(d.t) || !ok(d.g)
    || !d.t.every(t => t.id > 0 && Number.isSafeInteger(t.c) && t.c >= 2 && t.c <= 32 && ['wide', 'long', 'round'].includes(t.r) && Number.isFinite(t.x) && Number.isFinite(t.y))
    || !d.g.every(g => typeof g.note === 'string' && Number.isSafeInteger(g.s) && g.s > 0 && g.s <= MAX_GUESTS && (g.t === 0 || d.t.some(t => t.id === g.t)))) return null;
  const old = new Map(current.g.map(g => [g.id, g])), seen = new Set();
  const plan = { meta: d.meta || current.meta, initial: d.initial || current.initial, t: {}, g: {} }, replies = {};
  for (const t of d.t) plan.t['t' + t.id] = t;
  for (const g of d.g) {
    // The same id is only the same family if the name still matches.
    const was = old.get(g.id)?.n === g.n ? old.get(g.id) : null;
    let rk = validId(g.rk) ? g.rk : was?.rk;
    if (!rk || seen.has(rk)) rk = randomId('rsvp');
    seen.add(rk);
    const r = 'rs' in g ? g : was || {};
    plan.g['g' + g.id] = { ...g, rk };
    replies[rk] = { status: r.rs, count: r.rc, msg: r.rm, at: r.ra };
  }
  return fromDb(plan, replies);
}

const LABEL = { yes: 'מגיעים', no: 'לא מגיעים', maybe: 'אולי', '': 'טרם ענו' };
export const statusLabel = s => LABEL[s];
export function toCsv(state, linkFor) {
  // A leading = + - @ would run as a formula in a spreadsheet, and messages come from outside.
  const cell = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v; };
  const rows = [['קבוצה', 'שם', 'מס׳ נפשות', 'שולחן', 'אישור הגעה', 'כמה מגיעים', 'הערה', 'הודעה מהאורחים', 'קישור אישי']];
  for (const g of [...state.g].sort((a, b) => a.k - b.k || a.id - b.id))
    rows.push([state.meta['k' + g.k], g.n, g.s, g.t || '', LABEL[g.rs], g.rs === 'yes' ? g.rc : g.rs === 'no' ? 0 : '', g.note, g.rm, linkFor(g)]);
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}

/** Chairs chosen by hand are kept as "table:chair,chair", so they lapse by themselves when the guest changes table. */
export const chosenChairs = g => { const [t, list] = (g.p || '').split(':'); return list && +t === g.t ? list.split(',').map(Number) : []; };

/**
 * Who sits on each chair, given the chair centres relative to the table: one guest record or null per chair.
 * Hand-picked chairs come first. Everyone else fills the free chairs in order around the table, so a family
 * stays together. A chair picked twice (two people editing at once) goes to the first; the other finds a free one.
 */
export function seating(points, guests) {
  const out = Array(points.length).fill(null), rest = [];
  for (const g of guests) {
    let left = seats(g);
    for (const i of chosenChairs(g)) if (left && i < out.length && !out[i]) { out[i] = g; left--; }
    rest.push(...Array(left).fill(g));
  }
  const turn = p => (Math.atan2(p[1], p[0]) + 2 * Math.PI) % (2 * Math.PI);
  points.map((p, i) => [turn(p), i]).filter(([, i]) => !out[i]).slice(0, rest.length).sort((a, b) => a[0] - b[0]).forEach(([, i], k) => { out[i] = rest[k]; });
  return out;
}

/** Fixes an arrangement in place: every guest in it remembers the chairs they are on. */
export function pin(tableId, arrangement) {
  const chairs = new Map();
  arrangement.forEach((g, i) => { if (g) chairs.set(g, [...(chairs.get(g) || []), i]); });
  for (const [g, list] of chairs) g.p = tableId + ':' + list.join(',');
}

/** Breaks a name into at most three lines and picks the font size that fits them in a w × h label. */
export function fitName(name, w, h) {
  const words = name.trim().split(/\s+/), lines = [];
  const most = Math.max(9, Math.ceil(name.length / 3));
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && (lines.length === 3 || (last + ' ' + word).length <= most)) lines[lines.length - 1] = last + ' ' + word;
    else lines.push(word);
  }
  return { lines, size: Math.min(5.4, w / (Math.max(...lines.map(l => l.length)) * 0.56), h / (lines.length * 1.1)) };
}
