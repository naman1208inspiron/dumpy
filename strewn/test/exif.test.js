import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
import { takenAt } from '../web/js/exif.js';
const sharp = createRequire(import.meta.url)('sharp');
test('reads the moment a JPEG was taken', async () => {
  const b = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#777' } }).jpeg().withExif({ IFD0: { Make: 'X' }, IFD2: { DateTimeOriginal: '2026:11:05 08:09:10' } }).toBuffer();
  assert.equal(takenAt(new Uint8Array(b).buffer), new Date(2026, 10, 5, 8, 9, 10).getTime());
});
test('returns null for files without a date, and never throws on damaged ones', async () => {
  const b = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#777' } }).jpeg().toBuffer(); assert.equal(takenAt(new Uint8Array(b).buffer), null);
  assert.equal(takenAt(new ArrayBuffer(0)), null); const e = new Uint8Array(await sharp(b).withExif({ IFD2: { DateTimeOriginal: '2026:11:05 08:09:10' } }).jpeg().toBuffer());
  for (let i = 0; i < e.length; i += 3) assert.doesNotThrow(() => takenAt(e.slice(0, i).buffer)); for (let i = 2; i < 200; i++) { const x = e.slice(); x[i] = 255; assert.doesNotThrow(() => takenAt(x.buffer)); }
});
