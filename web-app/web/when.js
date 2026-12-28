// When was it taken? Everything here answers with the clock on the wall at that moment: '2025-04-03T18:20:11', or null.
const two = n => String(n).padStart(2, '0');
export const local = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
const sane = (s, now = Date.now()) => { const t = s && Date.parse(s), y = s && +s.slice(0, 4); return t && y >= 1990 && t < now + 864e5 && local(t).slice(0, 10) === s.slice(0, 10) ? s : null; };

/** '2025:04:03 18:20:11', the way cameras write it. */
export const fromCamera = v => { const m = /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(v || ''); return m ? sane(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`) : null; };

/** IMG-20250403-WA0007.jpg, Screenshot 2025-04-03 at 18.20.11.png, PXL_20250403_182011123.mp4 */
export function fromName(name) {
  const m = /(?<!\d)((?:19|20)\d\d)[-_.]?([01]\d)[-_.]?([0-3]\d)(?!\d{2,}[a-z])(?:(?:[-_ T]| at )([0-2]\d)[-_.:]?([0-5]\d)[-_.:]?([0-5]\d))?/.exec(name || ''); if (!m) return null;
  return sane(`${m[1]}-${m[2]}-${m[3]}T${m[4] && +m[4] < 24 ? `${m[4]}:${m[5]}:${m[6]}` : '12:00:00'}`);
}

/** Films carry their moment in the 'mvhd' box, counted in seconds since 1904, in world time. `read(from, to)` gives bytes. */
export async function fromFilm(read, size) {
  try {
    const box = async (from, to, want) => { for (let p = from, i = 0; p + 8 <= to && i < 200; i++) { const v = new DataView(await read(p, Math.min(to, p + 16))); let n = v.getUint32(0), head = 8; const kind = String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7)); if (n === 1) { n = Number(v.getBigUint64(8)); head = 16; } if (n === 0) n = to - p; if (kind === want) return [p + head, p + n]; if (n < 8) return null; p += n; } return null; };
    const moov = await box(0, size, 'moov'), mvhd = moov && await box(moov[0], Math.min(size, moov[1]), 'mvhd'); if (!mvhd) return null;
    const v = new DataView(await read(mvhd[0], mvhd[0] + 12)), t = v.getUint8(0) === 1 ? Number(v.getBigUint64(4)) : v.getUint32(4); return t ? sane(local((t - 2082844800) * 1000)) : null;
  } catch { return null; }
}

/** The file's own date is only believed when it is not simply the moment it was handed over. */
export const fromFile = (modified, now = Date.now()) => modified && now - modified > 36e5 ? sane(local(modified), now) : null;
