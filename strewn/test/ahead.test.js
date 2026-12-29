import test from 'node:test'; import assert from 'node:assert/strict';
// The page inside the Android app: the phone measures, the page only reads what it says.
const asked = [], line = [2, 101.5, 40.25, 900, 33.3, -5, 77, .1, .2, .3, .04, 11, 22, 33];
globalThis.window = globalThis; globalThis.StrewnPhone = { measures: () => true, isApp: () => true }; globalThis.document = { createElement: () => ({ getContext: () => ({}) }), hidden: false };
globalThis.fetch = async u => { asked.push(u); return { ok: true, text: async () => u.includes('measured') ? `7,${line}\nv9,${line}\n` : String(line) }; };
const A = await import('../web/js/ahead.js');
test('what the phone saw is read in the right order, and nothing is measured twice', async () => {
  await A.recall(); const p = { id: '7', t: 5 }; assert.equal(A.remembered(p), true); assert.equal(p.faces, 2); assert.deepEqual(p.f, { mean: 101.5, std: 40.25, sharp: 900, colour: 33.3, hash: [-5, 77], edges: .1, white: .2, sat: .3, clipped: .04, rgb: [11, 22, 33] });
  const n = asked.length; await A.measure({ id: 'v9', t: 1 }); assert.equal(asked.length, n); const q = { id: '8', t: 1 }; assert.equal(A.remembered(q), false); await A.measure(q); await A.measure(q); assert.equal(asked.length, n + 1); assert.equal(q.f.rgb[2], 33);
});
test('the first part of the photos is spread over all of them', () => {
  const l = Array.from({ length: 1000 }, (_, i) => i), s = A.spread(l); assert.deepEqual([...s].sort((a, b) => a - b), l); const first = s.slice(0, 50); for (let k = 0; k < 10; k++) assert.ok(first.filter(x => Math.floor(x / 100) === k).length >= 2, 'part ' + k);
});
