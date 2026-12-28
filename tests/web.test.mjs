import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { fromCamera, fromFile, fromFilm, fromName, local } from '../web-app/web/when.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
test('dates out of cameras and file names, never invented', () => {
  assert.equal(fromCamera('2025:04:03 18:20:11'), '2025-04-03T18:20:11'); for (const x of ['0000:00:00 00:00:00', '', null, '2025:02:31 10:00:00', '2090:01:01 10:00:00']) assert.equal(fromCamera(x), null);
  const names = { 'IMG-20250403-WA0007.jpg': '2025-04-03T12:00:00', 'Screenshot 2025-04-03 at 18.20.11.png': '2025-04-03T18:20:11', 'PXL_20250403_182011123.mp4': '2025-04-03T18:20:11', '20250403_182011.jpg': '2025-04-03T18:20:11', 'IMG_1234.jpeg': null, '1712345678901.jpg': null, 'DSC_20251340.jpg': null, 'IMG_20250231_101010.jpg': null }; for (const n in names) assert.equal(fromName(n), names[n], n);
});
test('the date of a file handed over just now is not believed', () => { const now = Date.now(); assert.equal(fromFile(now - 5000, now), null); assert.equal(fromFile(0, now), null); assert.equal(fromFile(now - 9e7, now), local(now - 9e7)); });
test('the moment inside a film, also behind the pictures and in both sizes', async () => {
  const box = (kind, ...parts) => { const b = Buffer.concat(parts), h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8); h.write(kind, 4); return Buffer.concat([h, b]); }, at = new Date(2025, 3, 3, 18, 20, 11), secs = at / 1000 + 2082844800, v0 = Buffer.alloc(100); v0.writeUInt32BE(secs, 4); const v1 = Buffer.alloc(112); v1[0] = 1; v1.writeBigUInt64BE(BigInt(secs), 4);
  for (const v of [v0, v1]) { const f = Buffer.concat([box('ftyp', Buffer.from('qt  ')), box('mdat', Buffer.alloc(5000)), box('moov', box('mvhd', v))]); assert.equal(await fromFilm(async (a, b) => new Uint8Array(f.subarray(a, b)).buffer, f.length), '2025-04-03T18:20:11'); }
  const none = Buffer.concat([box('ftyp', Buffer.from('qt  ')), box('moov', box('mvhd', Buffer.alloc(100)))]); assert.equal(await fromFilm(async (a, b) => new Uint8Array(none.subarray(a, b)).buffer, none.length), null); assert.equal(await fromFilm(async () => new ArrayBuffer(3), 3), null);
});
test('the built web app is complete and talks to nobody', { skip: !fs.existsSync(path.join(root, 'web-app/dist/sw.js')) && 'not built' }, () => {
  const dist = path.join(root, 'web-app/dist'), sw = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8'), kept = JSON.parse(/FILES = (\[.*?\]);/.exec(sw)[1]); assert.ok(kept.includes('./') && kept.includes('create/index.html') && kept.length > 30); for (const f of kept) assert.ok(fs.existsSync(path.join(dist, f)), f);
  const m = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8')); assert.equal(m.display, 'standalone'); for (const i of m.icons) assert.ok(fs.existsSync(path.join(dist, i.src))); for (const p of ['index.html', 'create/index.html']) { const csp = /Content-Security-Policy" content="([^"]+)/.exec(fs.readFileSync(path.join(dist, p), 'utf8'))[1]; assert.doesNotMatch(csp, /https?:|\*/, p); assert.match(csp, /connect-src 'self' blob:/); }
  for (const f of ['host.js', 'web.js', 'last.js']) assert.doesNotMatch(fs.readFileSync(path.join(dist, 'create', f), 'utf8'), /vault:\/\//);
});
