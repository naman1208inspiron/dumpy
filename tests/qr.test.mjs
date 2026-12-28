import test from 'node:test'; import assert from 'node:assert/strict';
import { draw, newCode, read } from '../src/ui/qr.js';
// A picture of the code as a camera sees it: turned, leaning, blurred, noisy, in uneven light, in the middle of other things.
function seen(q, { size = 9, turn = 0, lean = 0, noise = 0, shade = 0, blur = 0, W = 480, H = 480 }, rnd) {
  let g = new Float64Array(W * H); const c = Math.cos(turn), s = Math.sin(turn);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let X = x - W / 2, Y = y - H / 2; const z = 1 + lean * X / W; X /= z; Y /= z; const u = (X * c + Y * s) / size + 10.5, v = (-X * s + Y * c) / size + 10.5, r = Math.floor(v), k = Math.floor(u); g[y * W + x] = u < -3 || v < -3 || u > 24 || v > 24 ? 30 + 20 * Math.sin(x / 17) * Math.cos(y / 11) : q[r]?.[k] ? 25 : 235; }
  for (let n = 0; n < blur; n++) { const o = g.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; g[i] = (o[i] * 2 + o[i - 1] + o[i + 1] + o[i - W] + o[i + W]) / 6; } }
  return Uint8Array.from(g, (v, i) => Math.max(0, Math.min(255, v * (1 - shade * (i % W) / W) + (rnd() - .5) * noise)));
}
let k = 7; const rnd = () => (k = k * 16807 % 2147483647) / 2147483647;
test('a new code has eight letters that cannot be mixed up', () => { for (let i = 0; i < 200; i++) assert.match(newCode(), /^[A-HJKMNP-Z2-9]{8}$/); });
test('read back upright, turned, leaning, blurred, noisy and in shade', () => {
  let ok = 0, all = 0; const miss = [];
  for (let i = 0; i < 60; i++) { const code = newCode(), o = { size: 5 + rnd() * 9, turn: rnd() * 6.28, lean: (rnd() - .5) * .5, noise: rnd() * 60, shade: rnd() * .6, blur: Math.floor(rnd() * 3) }, got = read(seen(draw(code), o, rnd), 480, 480); all++; if (got === code) ok++; else { assert.equal(got, null, 'never a wrong code'); miss.push(o); } }
  assert.ok(ok / all > .9, `${ok} of ${all}: ${JSON.stringify(miss.slice(0, 4))}`);
});
test('nothing is found where there is no code, and it answers quickly', () => { const g = Uint8Array.from({ length: 480 * 480 }, () => rnd() * 255), t = Date.now(); assert.equal(read(g, 480, 480), null); assert.ok(Date.now() - t < 1500); });
