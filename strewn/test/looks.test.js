import test from 'node:test'; import assert from 'node:assert/strict';
import { LOOKS, FORMATS, layout, capacity } from '../web/js/looks.js';
const photos = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, w: i % 3 ? 3000 : 4000, h: i % 3 ? 4000 : 3000, t: new Date(2026, 11, 1 + i % 28, 12).getTime() }));
const dump = (look, format, n, seed = 1) => ({ look, format, seed, title: 'December', sub: '20 photos', photos: photos(n), adjust: {} });
test('there are ten looks with their own names', () => { assert.equal(LOOKS.length, 10); assert.equal(new Set(LOOKS.map(l => l.name)).size, 10); });
for (const l of LOOKS) test(`${l.name}: every count from 1 to 30 gives sound frames in every format`, () => {
  for (const f of Object.keys(FORMATS)) for (let n = 1; n <= 30; n++) for (let seed = 1; seed < 4; seed++) {
    const d = dump(l.id, f, n, seed), { W, H, cells, title } = layout(d), what = `${f} n=${n} seed=${seed}`;
    assert.equal(cells.length, Math.min(n, capacity(d)), what);
    for (const c of cells) { for (const k of ['x', 'y', 'w', 'h', 'r']) assert.ok(Number.isFinite(c[k]), `${what} ${k}`); assert.ok(c.w > W * .035 && c.h > W * .035, `${what}: too small ${c.w}x${c.h}`); assert.ok(c.x > -W * .1 && c.x < W * 1.1 && c.y > -H * .1 && c.y < H * 1.1, `${what}: off the page`); }
    assert.ok(title.x >= 0 && title.x + title.w <= W + 1 && title.y >= 0 && title.y + title.h <= H + 1, `${what}: title off the page`);
  }
});
test('the same seed gives the same layout and a new seed changes it', () => { const a = layout(dump('scatter', 'story', 9)), b = layout(dump('scatter', 'story', 9)), c = layout(dump('scatter', 'story', 9, 2)); assert.deepEqual(a.cells, b.cells); assert.notDeepEqual(a.cells, c.cells); });
