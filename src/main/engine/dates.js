// Decides when a photo was taken. All dates are wall-clock strings: YYYY-MM-DDTHH:MM:SS.
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

function valid(y, mo, d, h = 12, mi = 0, s = 0) {
  const t = new Date(y, mo - 1, d, h, mi, s);
  if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d) return null;
  if (y < 1980 || t.getTime() > Date.now() + 2 * 864e5) return null;
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(s)}`;
}

function fromExif(v) {
  const m = /^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(v || ''));
  return m ? valid(...m.slice(1).map(Number)) : null;
}

const FULL = /(?<!\d)((?:19[89]|20\d)\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:\s+at\s+|[-_ .T])*([01]\d|2[0-3])[-_.:]?([0-5]\d)[-_.:]?([0-5]\d)/i;
const DAY = /(?<!\d)((?:19[89]|20\d)\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)/;
const EPOCH = /(?<!\d)(1\d{12})(?!\d)/;

// Returns { at, dayOnly } or null.
function fromName(name) {
  let m = FULL.exec(name);
  if (m) { const at = valid(...m.slice(1).map(Number)); if (at) return { at, dayOnly: false }; }
  m = DAY.exec(name);
  if (m) { const at = valid(...m.slice(1).map(Number)); if (at) return { at, dayOnly: true }; }
  m = EPOCH.exec(name);
  if (m) { const d = new Date(Number(m[1])); if (d.getFullYear() >= 2005 && d <= new Date()) return { at: fmt(d), dayOnly: false }; }
  return null;
}

function pickDate({ exif, embedded, name, mtime, video }) {
  // Video headers store UTC, often the end of the clip. A full local time in the file name is more accurate.
  const named = video && fromName(name || '');
  if (named && !named.dayOnly) return { at: named.at, source: 'filename' };
  const e = fromExif(exif) || fromExif(embedded);
  if (e) return { at: e, source: 'camera' };
  const n = fromName(name || '');
  const file = fromExif(mtime);
  if (n) {
    // "IMG-20240131-WA0001" only knows the day; borrow the time if the file agrees on the day.
    if (n.dayOnly && file && file.slice(0, 10) === n.at.slice(0, 10)) return { at: file, source: 'filename' };
    return { at: n.at, source: 'filename' };
  }
  if (file) return { at: file, source: 'file' };
  return { at: fmt(new Date()), source: 'unknown' };
}
module.exports = { pickDate, fromName, fromExif, fmt };
