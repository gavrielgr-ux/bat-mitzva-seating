import test from 'node:test';
import assert from 'node:assert/strict';
import { diff, emptyState, fitName, flatten, fromBackup, fromDb, pin, randomId, seating, seats, toCsv } from '../model.js';

const P = 'plan-0123456789abcdef';
const guest = (o = {}) => ({ id: 0, n: 'א', s: 4, k: 0, note: '', t: 1, rk: randomId('rsvp'), p: '', rs: '', rc: 4, rm: '', ra: 0, ...o });
const plan = (...g) => ({ ...emptyState(), g });
// Behaves like the database: applies a patch to nested records, dropping nulls and empty nodes.
function store(patch, db = {}) {
  for (const [path, v] of Object.entries(patch)) {
    const keys = path.split('/'), last = keys.pop(), trail = [db];
    for (const k of keys) trail.push(trail.at(-1)[k] ||= {});
    if (v === null) delete trail.at(-1)[last]; else trail.at(-1)[last] = v;
    for (let i = keys.length; i; i--) if (!Object.keys(trail[i]).length) delete trail[i - 1][keys[i - 1]];
  }
  return db;
}
const load = db => fromDb(db[P], db);

test('state survives a round trip through the database', () => {
  const s = plan(guest(), guest({ id: 5, rs: 'yes', rc: 2, rm: 'שלום', ra: 9 }));
  assert.deepEqual(load(store(flatten(s, P))), s);
});
test('moving a guest writes one field only', () => {
  const s = plan(guest()), next = structuredClone(s);
  next.g[0].t = 3;
  assert.deepEqual(diff(flatten(s, P), flatten(next, P)).redo, { [`${P}/g/g0/t`]: 3 });
});
test('undo restores its own fields and keeps an answer that arrived in between', () => {
  const s = plan(guest()), db = store(flatten(s, P)), next = structuredClone(s);
  next.g[0].t = 3;
  const d = diff(flatten(s, P), flatten(next, P));
  store(d.redo, db);
  store({ [`${s.g[0].rk}/status`]: 'yes', [`${s.g[0].rk}/count`]: 2 }, db);
  store(d.undo, db);
  const g = load(db).g[0];
  assert.deepEqual([g.t, g.rs, g.rc], [1, 'yes', 2]);
});
test('deleting a guest removes the RSVP record too, and undo brings both back', () => {
  const s = plan(guest({ rs: 'no', ra: 4 })), db = store(flatten(s, P));
  const d = diff(flatten(s, P), flatten({ ...s, g: [] }, P));
  store(d.redo, db);
  assert.equal(db[s.g[0].rk], undefined);
  assert.deepEqual(load(store(d.undo, db)), s);
});
test('seats follow the answer', () => {
  assert.deepEqual(['', 'maybe', 'yes', 'no'].map(rs => seats(guest({ rs, rc: 3 }))), [4, 4, 3, 0]);
});
test('hostile or broken RSVP content is neutralised', () => {
  const s = plan(guest()), db = store(flatten(s, P));
  db[s.g[0].rk] = { status: '"><img>', count: 1e9, msg: { a: 1 }, n: 'other', s: 99 };
  const g = load(db).g[0];
  assert.deepEqual([g.rs, g.rc, g.rm, g.n, g.s], ['', 170, '', 'א', 4]);
});
test('a guest pointing at a deleted table is unassigned; a nameless leftover is ignored', () => {
  const db = store(flatten(plan(guest({ t: 1 })), P));
  delete db[P].t.t1; db[P].g.g77 = { t: 2 };
  assert.deepEqual(load(db).g.map(g => [g.id, g.t]), [[0, 0]]);
});
test('a backup from the original file loads and keeps existing links and answers', () => {
  const cur = plan(guest({ rs: 'yes', rc: 2 }));
  const old = { layout: 2, t: cur.t, g: [{ id: 0, n: 'א', s: 5, k: 0, note: '', t: 2 }, { id: 9, n: 'ב', s: 1, k: 1, note: '?', t: 0 }] };
  const s = fromBackup(old, cur);
  assert.deepEqual([s.g[0].rk, s.g[0].rs, s.g[0].s, s.g[0].t], [cur.g[0].rk, 'yes', 5, 2]);
  assert.match(s.g[1].rk, /^rsvp-[0-9a-f]{32}$/);
  assert.equal(fromBackup({ t: [], g: [{ id: 1 }] }, cur), null);
});
test('csv quotes and defuses formulas', () => {
  const csv = toCsv(plan(guest({ rm: '=HYPERLINK("x")' })), () => 'L');
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
});
const names = (pts, guests) => seating(pts, guests).map(g => g?.n || '');
test('chair names keep a family on neighbouring chairs and leave out people who declined', () => {
  // Chairs in the order the map fills them: both ends, then alternating sides.
  const pts = [[-70, 0], [70, 0], [-30, -50], [-30, 50], [30, -50], [30, 50]];
  const out = names(pts, [guest({ n: 'א', s: 3 }), guest({ n: 'ב', s: 2, rs: 'no' }), guest({ n: 'ג', s: 2 })]);
  assert.equal(out.filter(n => n === 'א').length, 3);
  assert.equal(out.filter(n => n === 'ג').length, 2);
  assert.equal(out[5], '');
  const ring = [1, 5, 3, 0, 2, 4].map(i => out[i]).filter(Boolean).join('');
  assert.ok('אאאגגאאאגג'.includes(ring), ring);
  assert.equal(seating(pts, [guest({ s: 9 })]).length, 6);
});
test('long names wrap to three lines at most without losing words', () => {
  const { lines, size } = fitName('אבי ושלומית בן דוידוביץ הגדול', 26, 16);
  assert.ok(lines.length <= 3 && size > 2);
  assert.equal(lines.join(' '), 'אבי ושלומית בן דוידוביץ הגדול');
});
test('a swap stays put, survives the database, and lapses when the guest changes table', () => {
  const pts = [[-70, 0], [70, 0], [-30, -50], [-30, 50]];
  const s = plan(guest({ id: 1, n: 'א', s: 2, rc: 2 }), guest({ id: 2, n: 'ב', s: 1, rc: 1 }));
  const before = seating(pts, s.g), a = [...before], j = a.findIndex(g => g.id === 2), i = a.findIndex(g => g.id === 1);
  [a[i], a[j]] = [a[j], a[i]];
  pin(1, a);
  const back = load(store(flatten(s, P)));
  assert.deepEqual(back, s);
  assert.deepEqual(seating(pts, back.g).map(g => g?.id), a.map(g => g?.id));
  // Someone added later takes the free chair and moves nobody.
  assert.deepEqual(seating(pts, [guest({ id: 0, n: 'ג', s: 1 }), ...back.g]).map(g => g.id), a.map(g => g?.id ?? 0));
  back.g[1].t = 2;
  assert.equal(seating(pts, [back.g[1]]).findIndex(Boolean), 0);
});
test('two guests holding the same chair, or a chair that is gone, still all get a seat', () => {
  const pts = [[-1, 0], [1, 0], [0, 1]];
  const out = seating(pts, [guest({ id: 1, s: 1, p: '1:1' }), guest({ id: 2, s: 1, p: '1:1' }), guest({ id: 3, s: 1, p: '1:9' })]);
  assert.equal(out[1].id, 1);
  assert.deepEqual(out.map(g => g.id).sort(), [1, 2, 3]);
});
