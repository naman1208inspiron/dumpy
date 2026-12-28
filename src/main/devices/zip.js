// Reads ZIP files without unpacking them to disk first. Large files (ZIP64) are supported.
const fs = require('node:fs'), fsp = require('node:fs/promises'), zlib = require('node:zlib');
const { Transform, pipeline } = require('node:stream');

const BROKEN = 'BAD_ZIP', big = (b, o) => Number(b.readBigUInt64LE(o));
/** Every file in the ZIP: { name, size, packed, method, crc, at, wall, utc }. `wall` is the time written in the ZIP, which has no time zone; `utc` is set only when the ZIP says it exactly. Both in milliseconds. */
async function listZip(file) {
  const fh = await fsp.open(file, 'r');
  try {
    const { size } = await fh.stat(), read = async (pos, len) => { if (pos < 0 || len < 0 || pos + len > size) throw new Error(BROKEN); const b = Buffer.alloc(len); let n = 0; while (n < len) { const { bytesRead } = await fh.read(b, n, len - n, pos + n); if (!bytesRead) throw new Error(BROKEN); n += bytesRead; } return b; };
    const tailLen = Math.min(size, 65557), tail = await read(size - tailLen, tailLen); let e = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50 && i + 22 + tail.readUInt16LE(i + 20) <= tail.length) { e = i; break; }
    if (e < 0) throw new Error(BROKEN);
    let count = tail.readUInt16LE(e + 10), len = tail.readUInt32LE(e + 12), start = tail.readUInt32LE(e + 16);
    if ((count === 0xffff || len === 0xffffffff || start === 0xffffffff) && e >= 20 && tail.readUInt32LE(e - 20) === 0x07064b50) {
      const z = await read(big(tail, e - 12), 56); if (z.readUInt32LE(0) !== 0x06064b50) throw new Error(BROKEN); count = big(z, 32); len = big(z, 40); start = big(z, 48);
    }
    if (len > 512 << 20) throw new Error(BROKEN); const d = await read(start, len), out = [];
    for (let p = 0, i = 0; i < count; i++) {
      if (p + 46 > d.length || d.readUInt32LE(p) !== 0x02014b50) throw new Error(BROKEN);
      const flags = d.readUInt16LE(p + 8), n = d.readUInt16LE(p + 28), x = d.readUInt16LE(p + 30), c = d.readUInt16LE(p + 32), t = d.readUInt16LE(p + 12), day = d.readUInt16LE(p + 14);
      const f = { name: d.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + n).replace(/\\/g, '/'), method: d.readUInt16LE(p + 10), crc: d.readUInt32LE(p + 16), packed: d.readUInt32LE(p + 20), size: d.readUInt32LE(p + 24), at: d.readUInt32LE(p + 42), locked: !!(flags & 1), utc: null,
        wall: day ? Date.UTC(1980 + (day >> 9), ((day >> 5) & 15) - 1, day & 31, t >> 11, (t >> 5) & 63, (t & 31) * 2) : null };
      for (let q = p + 46 + n, end = q + x; q + 4 <= end;) {
        const id = d.readUInt16LE(q), l = d.readUInt16LE(q + 2); let o = q + 4; if (o + l > end) break;
        if (id === 1) { if (f.size === 0xffffffff && o + 8 <= q + 4 + l) { f.size = big(d, o); o += 8; } if (f.packed === 0xffffffff && o + 8 <= q + 4 + l) { f.packed = big(d, o); o += 8; } if (f.at === 0xffffffff && o + 8 <= q + 4 + l) f.at = big(d, o); }
        else if (id === 0x5455 && l >= 5 && d[o] & 1) f.utc = d.readInt32LE(o + 1) * 1000;
        q += 4 + l;
      }
      if (!f.name.endsWith('/')) out.push(f); p += 46 + n + x + c;
    }
    return out;
  } catch (e) { if (e instanceof RangeError) throw new Error(BROKEN); throw e; } finally { await fh.close(); }
}
/** The unpacked bytes of one file. The stream fails if they are not exactly what the ZIP says they should be. */
async function openZip(file, f) {
  if (f.locked) throw new Error('This ZIP has a password'); if (f.method !== 0 && f.method !== 8) throw new Error('Packed in a way Dumpy cannot read');
  const fh = await fsp.open(file, 'r'), h = Buffer.alloc(30); try { await fh.read(h, 0, 30, f.at); } finally { await fh.close(); }
  if (h.readUInt32LE(0) !== 0x04034b50) throw new Error('This file is damaged in the ZIP');
  const from = f.at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28); let n = 0, crc = 0;
  const check = new Transform({ transform(c, _, cb) { n += c.length; if (n > f.size) return cb(new Error('This file is damaged in the ZIP')); crc = zlib.crc32(c, crc); cb(null, c); }, flush(cb) { cb(n === f.size && crc === f.crc ? null : new Error('This file is damaged in the ZIP')); } });
  if (!f.packed) { check.end(); return check; }
  const src = fs.createReadStream(file, { start: from, end: from + f.packed - 1, highWaterMark: 1 << 20 }), all = f.method ? [src, zlib.createInflateRaw(), check] : [src, check];
  pipeline(all, () => {}); return check;
}
module.exports = { listZip, openZip };
