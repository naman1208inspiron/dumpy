// Snapchat's own export ("My Data"), read as if it were a phone: ZIP files, or the folder they were unpacked to.
// The photos and videos carry no date or place of their own. Those are in memories_history.json, in the first ZIP, and
// nothing there names a file. What both have is the moment, so that is how they are brought together.
const fs = require('node:fs'), fsp = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { Transform } = require('node:stream'), { pipeline } = require('node:stream/promises');
const sharp = require('sharp');
const { listZip, openZip } = require('./zip'), { kindOf } = require('../engine/metadata'), { fmt } = require('../engine/dates');

const PART = /^(mydata~.+?)(?:-(\d+))?(?: ?\(\d+\))?\.zip$/i, DAY = /(?<!\d)(20\d\d-\d\d-\d\d)(?!\d)/, ID = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, QUARTER = 900;
const day = ms => new Date(ms).toISOString().slice(0, 10), stem = n => n.slice(0, n.length - path.extname(n).length);

/** The other parts of the same export lying next to the chosen one, and which numbers are missing. */
function partsOf(files) {
  const all = new Set(files.map(f => path.resolve(f))), had = new Map();
  for (const f of [...all]) { const m = PART.exec(path.basename(f)); if (!m) continue; let list; try { list = fs.readdirSync(path.dirname(f)); } catch { continue; } for (const n of list) { const x = PART.exec(n); if (x && x[1].toLowerCase() === m[1].toLowerCase()) all.add(path.join(path.dirname(f), n)); } }
  for (const f of all) { const m = PART.exec(path.basename(f)); if (m) { const k = m[1].toLowerCase(); if (!had.has(k)) had.set(k, new Set()); had.get(k).add(+(m[2] || 0)); } }
  const missing = []; for (const s of had.values()) { if (!s.has(0)) missing.push('the first one'); const low = s.has(1) ? 1 : 2; for (let i = low; i < Math.max(...s); i++) if (!s.has(i)) missing.push(`-${i}`); }
  return { files: [...all].sort((a, b) => (+(PART.exec(path.basename(a))?.[2] || 0) - +(PART.exec(path.basename(b))?.[2] || 0)) || a.localeCompare(b)), missing };
}
const place = s => { const m = /(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/.exec(String(s || '')); if (!m) return {}; const lat = +m[1], lon = +m[2]; return Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon) ? {} : { lat, lon }; };
const moment = s => { const m = /(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(String(s || '')); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null; };
/** Snapchat's list of memories: [{ utc, kind, lat, lon, ids }]. */
function readList(text, html) {
  let rows = [];
  if (html) for (const [, tr] of text.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) { const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1].replace(/<[^>]+>/g, ' ').trim()); if (td.length > 1) rows.push({ Date: td.find(x => moment(x)), 'Media Type': td.find(x => /^(image|video|photo)$/i.test(x)), Location: td.find(x => /latitude/i.test(x)), link: tr }); }
  else { const j = JSON.parse(text.replace(/^\uFEFF/, '')); rows = Object.values(j).filter(Array.isArray).flat(); }
  return rows.map(r => ({ utc: moment(r?.Date), kind: /video/i.test(r?.['Media Type']) ? 'video' : 'photo', ...place(r?.Location), ids: (Object.values(r || {}).filter(v => typeof v === 'string').join(' ').match(ID) || []).map(x => x.toLowerCase()), linked: /https?:\/\//i.test(Object.values(r || {}).join(' ')) })).filter(r => r.utc);
}
/**
 * Gives each file its row in the list. The time in a ZIP has no time zone, so all files may be off by the same whole
 * number of quarter hours, or by two such numbers when summer time is involved. The shifts most files agree on are used.
 */
function match(files, rows) {
  const free = new Set(rows), byId = new Map(), bySec = new Map(); for (const r of rows) { for (const i of r.ids) byId.set(i, r); const k = r.kind + r.utc / 1000; bySec.has(k) ? bySec.get(k).push(r) : bySec.set(k, [r]); }
  const give = (f, r) => { f.row = r; free.delete(r); };
  for (const f of files) { const r = (f.key.match(ID) || []).map(i => byId.get(i.toLowerCase())).find(x => x && free.has(x)); if (r) give(f, r); }
  const left = files.filter(f => !f.row && f.time != null), votes = new Map(), sorted = [...free].sort((a, b) => a.utc - b.utc), times = sorted.map(r => r.utc);
  const from = t => { let a = 0, b = times.length; while (a < b) { const m = (a + b) >> 1; times[m] < t ? a = m + 1 : b = m; } return a; }, SPAN = 15 * 36e5;
  for (const f of left) { const seen = new Set(); for (let i = from(f.time - SPAN); i < sorted.length && times[i] <= f.time + SPAN; i++) { const r = sorted[i]; if (r.kind !== f.kind || (f.day && day(r.utc) !== f.day)) continue; const d = (f.time - r.utc) / 1000, q = Math.round(d / QUARTER) * QUARTER; if (Math.abs(d - q) <= 2) seen.add(q); } for (const q of seen) votes.set(q, (votes.get(q) || 0) + 1); }
  const order = [...votes].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0])).filter(([, n], i) => !i || n >= Math.max(2, left.length * .05)).map(x => x[0]);
  // A ZIP only knows every other second, so a snap is at its time or one second later. Those come first, before a neighbour can take the row.
  for (const q of order) for (const near of [0, 1, -1, 2, -2]) for (const f of left) { if (f.row) continue; const r = bySec.get(f.kind + (f.time / 1000 - q + near))?.find(x => free.has(x) && (!f.day || day(x.utc) === f.day)); if (r) give(f, r); }
  for (const f of left) if (!f.row) { const q = order.find(x => !f.day || day(f.time - x * 1000) === f.day); if (q !== undefined || (f.day && day(f.time) === f.day)) f.guess = f.time - (q || 0) * 1000; }
  return free.size;
}

class SnapAdapter {
  /** files: the ZIPs, or folder: where they were unpacked. captions: put text and stickers back on photos. */
  constructor({ files, folder, captions = true }) { this.files = files || []; this.folder = folder; this.captions = captions; this.at = new Map(); this.report = null; this.drawn = 0; this.undrawn = 0; }
  async check() { if (this.folder ? !fs.existsSync(this.folder) : this.files.some(f => !fs.existsSync(f) && !this.bad?.has(f))) throw new Error('SNAP_GONE'); }
  async list(signal, bad) {
    const out = [];
    if (this.folder) { const w = d => { const t = new Date(d); return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate(), t.getHours(), t.getMinutes(), t.getSeconds()); };
      for (const e of await fsp.readdir(this.folder, { recursive: true, withFileTypes: true })) { signal?.throwIfAborted(); if (!e.isFile()) continue; const f = path.join(e.parentPath, e.name), rel = path.relative(path.dirname(this.folder), f).replace(/\\/g, '/'); if (!/(^|\/)(memories|json|html)\//i.test(rel)) continue; const s = await fsp.stat(f).catch(() => null); if (s) out.push({ name: rel, size: s.size, wall: w(s.mtimeMs), utc: null, disk: f }); } }
    else for (const f of this.files) { signal?.throwIfAborted(); try { for (const e of await listZip(f)) out.push({ ...e, zip: f }); } catch (e) { bad.push(path.basename(f)); this.bad.add(f); } }
    return out;
  }
  async open(e) { return e.disk ? fs.createReadStream(e.disk, { highWaterMark: 1 << 20 }) : openZip(e.zip, e); }
  async bytes(e, max) { if (e.size > max) throw new Error('Too large'); const l = []; for await (const c of await this.open(e)) l.push(c); return Buffer.concat(l); }
  async scan({ onItems, onProgress, signal }) {
    this.bad = new Set(); await this.check(); const bad = [], all = await this.list(signal, bad), mains = new Map(), covers = new Map(), lists = { json: [], html: [] };
    for (const e of all) {
      const n = path.posix.basename(e.name); if (/^memories_history\.(json|html)$/i.test(n)) { lists[/json$/i.test(n) ? 'json' : 'html'].push(e); continue; }
      if (!/(^|\/)memories\//i.test(e.name) || n.startsWith('.')) continue; const base = stem(n), m = /^(.*?)[-_]*(main|overlay)$/i.exec(base), key = (m ? m[1] : base).toLowerCase(), over = m && /overlay/i.test(m[2]);
      if (over) { if (!covers.has(key)) covers.set(key, e); continue; } const kind = kindOf(n); if (!kind || !e.size) continue;
      // The same memory can be in more than one part. Different files that share a name are all kept.
      const id = `${n.toLowerCase()}|${e.size}|${e.crc ?? ''}`; if (!mains.has(id)) mains.set(id, { e, n, key, kind, time: e.utc ?? e.wall, day: DAY.exec(n)?.[1] || null });
    }
    // Two exports list the same memories twice, so a row counts as often as the list that has it most.
    const rows = [], had = new Map(); for (const kind of ['json', 'html']) if (!rows.length) for (const e of lists[kind]) {
      try { const mine = new Map(); for (const r of readList((await this.bytes(e, 256 << 20)).toString('utf8'), kind === 'html')) { const k = `${r.kind}|${r.utc}|${r.lat}|${r.lon}`, n = (mine.get(k) || 0) + 1; mine.set(k, n); if (n > (had.get(k) || 0)) { had.set(k, n); rows.push(r); } } }
      catch { signal?.throwIfAborted(); bad.push(path.posix.basename(e.name)); }
    }
    const files = [...mains.values()], gone = match(files, rows), used = new Set(), items = [];
    for (const f of files) {
      signal?.throwIfAborted(); const utc = f.row?.utc ?? f.guess ?? null, exact = utc != null ? fmt(new Date(utc)) : f.day ? `${f.day}T12:00:00` : null, ext = path.extname(f.n).toLowerCase();
      let p = f.n; for (let i = 2; used.has(p.toLowerCase()); i++) p = `${stem(f.n)} (${i})${ext}`; used.add(p.toLowerCase());
      const over = covers.get(f.key), it = { path: p, name: utc != null ? `Snapchat-${exact.slice(0, 10)}-${exact.slice(11).replace(/:/g, '')}${ext}` : f.n, size: f.e.size, mtime: utc != null ? new Date(utc).toISOString() : '', authored: exact || undefined, exact, lat: f.row?.lat, lon: f.row?.lon, caption: !!over };
      this.at.set(p, { e: f.e, over }); items.push(it);
    }
    for (let i = 0; i < items.length; i += 500) { onItems(items.slice(i, i + 500)); onProgress({ count: Math.min(items.length, i + 500), folder: 'Snapchat' }); }
    const times = items.map(i => i.exact).filter(Boolean).sort();
    this.report = { files: items.length, listed: rows.length, gone, noList: !rows.length, links: rows.some(r => r.linked), bad, first: times[0] || null, last: times.at(-1) || null, dayOnly: items.filter(i => i.exact && !i.mtime).length, photoCaptions: items.filter(i => i.caption && kindOf(i.name) === 'photo').length, videoCaptions: items.filter(i => i.caption && kindOf(i.name) === 'video').length };
    return { failedFolders: 0 };
  }
  async pull(p, dest, { signal, onBytes } = {}) {
    await this.check(); const s = this.at.get(p.path); if (!s) throw new Error('Not in these files'); const h = crypto.createHash('sha256'); let size = 0;
    await pipeline(await this.open(s.e), new Transform({ transform(c, _, cb) { h.update(c); size += c.length; onBytes?.(size); cb(null, c); } }), fs.createWriteStream(dest, { flags: 'wx', flush: true }), { signal });
    const plain = { size, sha256: h.digest('hex') }; if (!this.captions || !s.over || kindOf(p.name) !== 'photo') return plain;
    // The words and stickers are a second, see-through picture. If it cannot be read, the photo is kept without them.
    try { const b = await draw(dest, await this.bytes(s.over, 64 << 20), path.extname(p.name)); if (!b) return plain; await fsp.writeFile(dest, b, { flush: true }); this.drawn++; return { size, made: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') }; }
    catch { this.undrawn++; return plain; }
  }
}
/** The photo with its overlay on top, or null when there is nothing on the overlay. The file itself is not touched. */
async function draw(file, over, ext) {
  const { channels } = await sharp(over).ensureAlpha().stats(); if (!channels.at(-1).max) return null;
  const { data, info } = await sharp(await fsp.readFile(file)).rotate().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  // An overlay can have another size. Snapchat fills the photo with it and cuts off what sticks out.
  const top = await sharp(over).resize(info.width, info.height, { fit: 'cover' }).png().toBuffer(), img = sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).composite([{ input: top }]);
  return (ext === '.png' ? img.png() : ext === '.webp' ? img.webp({ quality: 95 }) : img.jpeg({ quality: 94, chromaSubsampling: '4:4:4' })).toBuffer();
}
module.exports = { SnapAdapter, partsOf, readList, match };
