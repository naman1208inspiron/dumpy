// Saving a recap on a phone with little memory: no picture may be dropped while it is still on the screen.
import test from 'node:test'; import assert from 'node:assert/strict';
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Linux; Android 14', platform: 'Linux', maxTouchPoints: 5, deviceMemory: 3 }, configurable: true });
globalThis.window = globalThis; globalThis.location = { search: '?lite=1' }; globalThis.StrewnPhone = {};
const all = new Map(); let live = 0, top = 0;
globalThis.fetch = async u => ({ ok: true, blob: async () => u });
globalThis.createImageBitmap = async u => { const q = new URL(u, 'http://x').searchParams, p = all.get(q.get('id')), k = +q.get('s') / Math.max(p.w, p.h), width = Math.round(p.w * k), height = Math.round(p.h * k), b = { width, height, open: true, close() { b.open = false; live -= width * height; } }; live += width * height; top = Math.max(top, live); return b; };
const { film, STYLES } = await import('../web/js/film.js'), { lite } = await import('../web/js/source.js'), { load, loadClips, peek, clip } = await import('../web/js/store.js');
test('every picture of a moment is in memory when it is drawn, and the memory stays small', async () => {
  assert.ok(lite); for (const s of STYLES) {
    const photos = Array.from({ length: 90 }, (_, i) => ({ id: (i % 9 === 4 ? 'v' : 'p') + s.id + i, video: i % 9 === 4, w: i % 3 ? 3000 : 4000, h: i % 3 ? 4000 : 3000, s: 1, t: new Date(2026, Math.floor(i / 7.5), 1 + i % 28, 9).getTime(), f: { rgb: [150, 90, i], hash: [1, 2] } })); for (const p of photos) all.set(p.id, p);
    const f = film({ style: s.id, photos, year: true, title: 'x', sub: '', seed: 4, stats: { photos: 1, videos: 0, days: 1 } });
    for (let i = 0; i < f.dur * 30; i += s.board ? 3 : 1) { /* boards move slowly */ const need = f.needs(i / 30); await load(need, 'none'); await loadClips(need, 'none'); for (const n of need) assert.ok((clip(n.p, n.at) || peek(n.p, n.px))?.open, `${s.id} at ${(i / 30).toFixed(1)} s`); }
  } assert.ok(top < 24e6, `${(top / 1e6).toFixed(0)} million dots at most`);
});
