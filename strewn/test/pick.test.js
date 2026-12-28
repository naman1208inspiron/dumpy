import test from 'node:test'; import assert from 'node:assert/strict';
import { features, hamming, reject, score, sift, choose, ranges } from '../web/js/pick.js';
const W = 128, H = 96;
function image(f) { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [r, g, b] = f(x, y), i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return features(d, W, H); }
let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
const scene = (k = 1) => image((x, y) => { const v = (Math.floor(x / (9 + k)) + Math.floor(y / (7 + k * 2))) % 2 ? 190 : 60; return [v, v * .7 + k * 5, 200 - v]; });
const cam = (o = {}) => ({ id: 'p1', t: 1e12, w: 4000, h: 3000, path: 'DCIM/Camera/', name: 'IMG_1.jpg', video: false, faces: 0, ...o });

test('a normal camera photo is kept', () => assert.equal(reject(cam(), scene()), null));
test('screenshots are left out by folder, by name, and as PNGs with a screen shape', () => {
  assert.equal(reject(cam({ path: 'Pictures/Screenshots/' }), scene()), 'screenshot');
  assert.equal(reject(cam({ name: 'Screenshot_2026.jpg', path: 'DCIM/' }), scene()), 'screenshot');
  assert.equal(reject(cam({ name: 'IMG_2.PNG', path: '', w: 1170, h: 2532 }), scene()), 'screenshot');
});
test('a page of text is a document', () => assert.equal(reject(cam(), image((x, y) => y % 8 < 3 && x % 5 < 3 && x > 12 && x < 116 ? [40, 40, 42] : [238, 238, 235])), 'document'));
test('a bright snowy or white scene with colour is not a document', () => assert.equal(reject(cam(), image((x, y) => y < 50 ? [235, 238, 245] : (x >> 3) % 2 ? [200, 90, 70] : [40, 120, 80])), null));
test('dark, blurry and tiny photos are left out', () => {
  assert.equal(reject(cam(), image(() => [6 + R() * 8, 6, 8])), 'dark');
  assert.equal(reject(cam(), image((x, y) => [120 + 60 * Math.sin(x / 40), 110 + 40 * Math.cos(y / 40), 120])), 'blurry');
  assert.equal(reject(cam({ w: 300, h: 200 }), scene()), 'tiny');
});
test('the same picture has a close fingerprint, a different one does not', () => {
  const a = image((x, y) => [x * 2, y * 2, 90]), b = image((x, y) => [x * 2 + R() * 6, y * 2 + R() * 6, 96]), c = image((x, y) => [250 - x * 2, 128 + 120 * Math.sin(x / 9), 40]);
  assert.ok(hamming(a.hash, b.hash) <= 6); assert.ok(hamming(a.hash, c.hash) > 16);
});
test('faces, sharpness and the camera folder raise the score', () => {
  const f = scene(); assert.ok(score(cam({ faces: 2 }), f) > score(cam(), f)); assert.ok(score(cam(), f) > score(cam({ path: 'Android/media/com.whatsapp/WhatsApp Images/' }), f));
});
test('sift keeps the best of a burst and says why the others went', () => {
  const f = scene(), list = [cam({ id: 'a', f, t: 1000 }), cam({ id: 'b', f, t: 3000, faces: 2 }), cam({ id: 'c', f: scene(6), t: 9e8 }), cam({ id: 'd', f, t: 5000, path: 'Pictures/Screenshots/' })];
  const r = sift(list); assert.deepEqual(r.good.map(p => p.id).sort(), ['b', 'c']); assert.deepEqual(Object.fromEntries(r.left.map(p => [p.id, p.why])), { a: 'copy', d: 'screenshot' });
});
test('choose spreads over time, never repeats, and copes with asking for too many', () => {
  const list = []; for (let i = 0; i < 60; i++) list.push(cam({ id: 'p' + i, t: i < 50 ? i * 1000 : i * 864e5, f: scene(i % 9), s: i < 50 ? 1 : .8 }));
  const got = choose(list, 12); assert.equal(got.length, 12); assert.equal(new Set(got.map(p => p.id)).size, 12); assert.ok(got.filter(p => +p.id.slice(1) >= 50).length >= 4, 'one busy morning must not take everything');
  assert.equal(choose(list, 500).length, 60); assert.deepEqual(choose([], 5), []);
  const rest = got.slice(1).map(p => p.t); assert.deepEqual(rest, [...rest].sort((a, b) => a - b));
});
test('ranges line up with the calendar', () => {
  const r = Object.fromEntries(ranges(new Date(2026, 11, 24, 21)).map(x => [x.key, x])), d = ms => new Date(ms).toDateString();
  assert.equal(d(r.week.from), new Date(2026, 11, 21).toDateString()); assert.equal(d(r.lastweek.from), new Date(2026, 11, 14).toDateString()); assert.equal(r.lastweek.to, r.week.from);
  assert.equal(d(r.weekend.from), new Date(2026, 11, 19).toDateString()); assert.equal(d(r.lastmonth.from), new Date(2026, 10, 1).toDateString()); assert.equal(r.lastmonth.title, 'November'); assert.equal(r.lastmonth.to, r.month.from); assert.equal(d(r.year.from), new Date(2026, 0, 1).toDateString());
  const jan = Object.fromEntries(ranges(new Date(2027, 0, 3, 9)).map(x => [x.key, x])); assert.equal(jan.lastmonth.title, 'December'); assert.equal(d(jan.weekend.from), new Date(2027, 0, 2).toDateString()); assert.equal(d(jan.week.from), new Date(2026, 11, 28).toDateString());
});
