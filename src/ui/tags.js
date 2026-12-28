// Folder names as tags, and what they say about the date. Plain functions, tested in tests/tags.test.mjs.
import { A } from './rows.js';

// Names every phone, camera or Windows gives by itself. They can be searched, but say nothing as a tag.
const DULL = /^(dcim|camera|camera roll|pictures|my pictures|photos?|images?|videos?|my videos|movies|downloads?|desktop|documents|my documents|new folder( ?\(\d+\))?|untitled folder|\d{3}([a-z_]{2,8}\d*|_\d+|__?[a-z0-9]+)|private|users|sent|media)$/i;
export const folders = r => r[A.tags] ? r[A.tags].split('\n') : [];
export const tagsOf = r => folders(r).filter(t => !DULL.test(t));
const low = s => s.toLowerCase();
export const hasTag = (r, tag) => !!r[A.tags] && low('\n' + r[A.tags] + '\n').includes('\n' + low(tag) + '\n');
/** Every tag in these rows with how many photos have it and one photo to show for it, most used first: [{ name, n, cover }]. */
export function allTags(rows) {
  const m = new Map(), split = new Map();
  for (const r of rows) { if (!r[A.tags]) continue; let l = split.get(r[A.tags]); if (!l) split.set(r[A.tags], l = tagsOf(r)); for (const t of l) { const k = low(t), e = m.get(k); if (e) { e.n++; if (!e.cover && r[A.thumb] === 1) e.cover = r[A.id]; } else m.set(k, { name: t, n: 1, cover: r[A.thumb] === 1 ? r[A.id] : null }); } }
  return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, undefined, { numeric: true }));
}
/** Tags for what is typed: those that start with it first, then those with a word that does, then the rest that contain it. */
export function suggest(tags, q, not = [], max = 7) {
  const s = low(q.trim()), out = new Set(not.map(low)), rank = t => { const n = low(t.name); return !s || n.startsWith(s) ? 0 : n.split(/[^\p{L}\p{N}]+/u).some(w => w.startsWith(s)) ? 1 : n.includes(s) ? 2 : 9; };
  return tags.filter(t => !out.has(low(t.name))).map(t => [rank(t), t]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, max).map(x => x[1]);
}

const NAMES = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?', M3 = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const Y = '(?<!\\d)((?:18|19|20)\\d\\d)(?!\\d)', MM = '(0?[1-9]|1[0-2])', two = n => String(n).padStart(2, '0');
/** What one folder name says: { year, month } with month 0 when it is not in the name, or null. */
export function dateIn(name, now = new Date()) {
  const fine = (y, m = 0) => y >= 1826 && (y < now.getFullYear() || (y === now.getFullYear() && m <= now.getMonth() + 1)) ? { year: y, month: m } : null; let m;
  if ((m = new RegExp(`${Y}[-_. ]${MM}(?!\\d)`).exec(name)) || (m = /(?<!\d)((?:19|20)\d\d)(0[1-9]|1[0-2])(?:[0-3]\d)?(?!\d)/.exec(name))) { const r = fine(+m[1], +m[2]); if (r) return r; }
  if ((m = new RegExp(`(?<!\\d)(?:[0-3]?\\d[-_. ])?${MM}[-_. ]((?:19|20)\\d\\d)(?!\\d)`).exec(name))) { const r = fine(+m[2], +m[1]); if (r) return r; }
  if (!(m = new RegExp(Y).exec(name))) return null; const word = new RegExp(`(?<![\\p{L}])(${NAMES})(?![\\p{L}])`, 'iu').exec(name);
  return (word && fine(+m[1], M3.indexOf(low(word[1]).slice(0, 3)) + 1)) || fine(+m[1]);
}
const monthIn = name => { const w = new RegExp(`^\\W*(?:\\d{1,2}\\W+)?(${NAMES})(?![\\p{L}])`, 'iu').exec(name); return w ? M3.indexOf(low(w[1]).slice(0, 3)) + 1 : /^(0[1-9]|1[0-2])$/.test(name.trim()) ? +name : 0; };
/** The innermost folder that names a year decides; a month may stand in a folder inside it, as in 2019 / May. */
export function guessDate(path, now = new Date()) {
  for (let i = path.length - 1; i >= 0; i--) { const d = dateIn(path[i], now); if (!d) continue; if (!d.month) for (let j = path.length - 1; j > i; j--) { const m = monthIn(path[j]); if (m && !(d.year === now.getFullYear() && m > now.getMonth() + 1)) return { year: d.year, month: m, from: path[i] }; } return { ...d, from: path[i] }; }
  return null;
}
export const dateText = (year, month) => month ? `${year}-${two(month)}` : String(year);
