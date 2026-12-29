import test from 'node:test'; import assert from 'node:assert/strict'; import { build } from 'vite'; import { pathToFileURL } from 'node:url'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
const out = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvu-'));
await build({ configFile: false, logLevel: 'error', build: { outDir: out, emptyOutDir: false, minify: false, lib: { entry: 'src/ui/unrolled.js', formats: ['es'], fileName: 'u' } } });
const U = await import(pathToFileURL(path.join(out, fs.readdirSync(out).find(f => /^u\.m?js$/.test(f)))));
const row = (id, at, x = {}) => { const r = [id, at, x.video ? 1 : 0, 4, 3, 0, x.dur || 0, x.name || `IMG_${id}.jpg`, x.size || 1000, '#888888', 1, null, 1, 1]; return r; };
test('the numbers of a year', () => {
  const list = [row(1, '2026-01-01T09:00:00'), row(2, '2026-01-02T22:00:00'), row(3, '2026-01-02T22:30:00'), row(4, '2026-05-02T10:00:00', { name: 'Screenshot_20260502.png' }), row(5, '2026-06-01T22:00:00', { video: 1, dur: 95, size: 9e8 }), row(6, '2026-06-02T22:10:00', { video: 1, dur: 200, size: 1e8 }), row(7, '2025-06-02T10:00:00')];
  const s = U.statsOf(list, 2026, [[1, 28.61, 77.21], [2, 28.6, 77.2], [3, 19.08, 72.88]]);
  assert.equal(s.photos.length, 3); assert.equal(s.videos.length, 2); assert.equal(s.shots.length, 1); assert.equal(s.longest[0], 6); assert.equal(s.biggest[0], 5); assert.equal(s.watch, 295); assert.equal(s.busy.day, '2026-01-02'); assert.equal(s.hour, 22); assert.equal(s.places.length, 2); assert.equal(s.places[0].name, 'Delhi');
});
test('a year needs enough photos; early in January the last one counts', () => {
  const many = y => Array.from({ length: 30 }, (_, i) => row(i, `${y}-03-${String(1 + i % 28).padStart(2, '0')}T10:00:00`));
  assert.equal(U.yearOf(many(2026), new Date(2026, 11, 31)), 2026); assert.equal(U.yearOf(many(2026), new Date(2027, 0, 2)), 2026); assert.equal(U.yearOf(many(2026).slice(0, 5), new Date(2026, 11, 20)), null);
  for (const [y, m, d, want] of [[2027, 11, 14, null], [2027, 11, 15, 2027], [2028, 0, 31, 2027], [2028, 1, 1, null], [2027, 5, 1, null]]) assert.equal(U.yearOf(many(2027), new Date(y, m, d)), want);
});
test('Home offers the year in its season, and the last full month otherwise', () => {
  const days = (m, n) => Array.from({ length: n }, (_, i) => row(m + i, `${m}-${String(1 + i % 28).padStart(2, '0')}T10:00:00`)), l = [...days('2027-03', 15), ...days('2027-02', 5), ...days('2027-01', 20)], at = (y, m, d) => new Date(y, m, d);
  const of = (...a) => U.rewindsOf(...a).map(x => x.about); assert.deepEqual(U.rewindsOf(l, 2026, at(2026, 11, 20)), [{ about: '2026', label: '2026 rewind' }]); assert.deepEqual(U.rewindsOf(l, null, at(2027, 3, 1)), [{ about: '2027-03', label: 'March rewind' }]);
  const old = [...l, ...days('2026-05', 28)]; assert.deepEqual(of(old, null, at(2027, 3, 1)), ['2027-03', '2026'], 'last year stays beside the month'); assert.deepEqual(of(old, null, at(2027, 11, 14)), ['2027-03', '2026']); assert.deepEqual(of(old, 2027, at(2027, 11, 15)), ['2027']);
  assert.equal(of(l, null, at(2027, 2, 31))[0], '2027-01', 'a month with few photos is passed over, and this month is not over yet'); assert.deepEqual(of([], null, at(2027, 3, 1)), []);
});
test.after(() => fs.rmSync(out, { recursive: true, force: true }));
