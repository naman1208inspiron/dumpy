// The moment a JPEG was taken (EXIF DateTimeOriginal), in local time, or null.
export function takenAt(buffer) {
  try {
    const v = new DataView(buffer); if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return null;
    for (let p = 2; p + 4 < v.byteLength;) {
      const m = v.getUint16(p), size = v.getUint16(p + 2); if (m >> 8 !== 0xFF || m === 0xFFDA || size < 2) return null;
      if (m === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) return date(v, p + 10);
      p += 2 + size;
    }
  } catch { /* cut short or damaged: treat as undated */ }
  return null;
}
function date(v, t) {
  const le = v.getUint16(t) === 0x4949, u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
  const find = (ifd, tag) => { for (let i = 0, n = u16(ifd); i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === tag) return u32(e + 8); } return 0; };
  const read = at => { let s = ''; for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(t + at + i)); const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(s); if (!m || +m[1] < 1990) return null; return new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(); };
  const first = u32(4), sub = find(first, 0x8769), at = (sub && find(sub, 0x9003)) || find(first, 0x0132); return at ? read(at) : null;
}
