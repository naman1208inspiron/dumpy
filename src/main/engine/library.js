const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const { pipeline } = require('node:stream/promises');
const sharp = require('sharp');
const { openDb } = require('./db');
const { fmt, fromExif, pickDate } = require('./dates');
const { readMeta, kindOf, isHeic } = require('./metadata');

sharp.cache(false); // otherwise Windows keeps files locked after a thumbnail is made
const now = () => fmt(new Date());
const exists = p => fsp.access(p).then(() => true, () => false);

async function hashFile(file, onBytes) {
  const h = crypto.createHash('sha256');
  for await (const c of fs.createReadStream(file, { highWaterMark: 1 << 20 })) { h.update(c); onBytes?.(c.length); }
  return h.digest('hex');
}
// What changes when anything touches a file, even if its date is put back afterwards.
const markOf = f => fsp.stat(f, { bigint: true }).then(s => `${s.size}|${s.mtimeNs}|${s.ctimeNs}|${s.ino}`, () => null);
const PROOF_DAYS = 14, NO_DATE = 'No date';
function safeName(name) {
  let n = name.split(/[\\/]/).pop().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'file';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n)) n = '_' + n;
  if (n.length > 150) { const e = path.extname(n).slice(0, 10); n = n.slice(0, 150 - e.length) + e; }
  return n;
}

// The library: files on disk under <root>/<profile>/YYYY/MM/DD plus <root>/.vault for the index and thumbnails.
class Library {
  constructor(root, { recycle, shellThumb, emit } = {}) {
    this.root = root;
    this.recycle = recycle || (f => fsp.rm(f, { force: true }));
    this.shellThumb = shellThumb; this.emit = emit || (() => {});
    this.vault = path.join(root, '.vault'); this.incoming = path.join(this.vault, 'incoming');
    for (const d of ['incoming', 'thumbs', 'previews', 'phone']) fs.mkdirSync(path.join(this.vault, d), { recursive: true });
    // Leftovers of an interrupted copy were never part of the library.
    for (const d of ['incoming', 'phone']) for (const f of fs.readdirSync(path.join(this.vault, d))) fs.rmSync(path.join(this.vault, d, f), { force: true });
    fs.rmSync(path.join(this.vault, 'look'), { force: true, recursive: true });
    this.db = openDb(path.join(this.vault, 'library.db'));
    this.db.run("UPDATE sessions SET status='interrupted', ended_at=? WHERE status='running'", now());
    this.queue = []; this.active = 0; this.closed = false; this.heicJobs = new Map();
  }
  abs(rel) {
    const p = path.resolve(this.root, rel);
    if (!p.startsWith(path.resolve(this.root) + path.sep)) throw new Error('Path outside library');
    return p;
  }
  row(id) { return this.db.get('SELECT * FROM media WHERE id=?', id); }
  byHash(hash, who = 1) { return this.db.get('SELECT * FROM media WHERE profile_id=? AND hash=?', who, hash); }
  thumbPath(id) { return path.join(this.vault, 'thumbs', String(id % 100).padStart(2, '0'), `${id}.webp`); }
  previewPath(id) { return path.join(this.vault, 'previews', `${id}.jpg`); }

  // Moves an already verified file into place and records it. Never overwrites.
  async adopt(tmp, { name, mtime, authored, hash, size, sessionId, who = 1, loose = false, exact = null, lat, lon }) {
    const meta = await readMeta(tmp, name); if (meta.lat == null && lat != null && lon != null) { meta.lat = lat; meta.lon = lon; }
    const date = exact ? { at: exact, source: 'camera' } : pickDate({ exif: meta.taken, embedded: authored, name, mtime, video: kindOf(name) === 'video' });
    // In a folder on a laptop, the file's own date is often only the day it was copied or downloaded. Such a photo is
    // kept apart instead of being shown on a wrong day.
    if (loose && (date.source === 'file' || date.source === 'unknown')) date.source = 'guess';
    const folder = this.db.get('SELECT folder FROM profiles WHERE id=?', who).folder;
    const dirRel = date.source === 'guess' ? path.join(folder, NO_DATE) : path.join(folder, ...date.at.slice(0, 10).split('-'));
    await fsp.mkdir(this.abs(dirRel), { recursive: true });
    const clean = safeName(name), e = path.extname(clean), base = clean.slice(0, clean.length - e.length);
    let rel, reuse = false;
    for (let i = 1; ; i++) {
      rel = path.join(dirRel, i === 1 ? clean : `${base} (${i})${e}`);
      if (!await exists(this.abs(rel))) break;
      // Same bytes on disk but not indexed: a crash landed between the move and the index write.
      if (!this.db.get('SELECT 1 x FROM media WHERE rel_path=?', rel) && await hashFile(this.abs(rel)) === hash) { reuse = true; break; }
    }
    if (reuse) await fsp.rm(tmp); else await fsp.rename(tmp, this.abs(rel));
    const when = new Date(mtime || date.at); if (!isNaN(when)) await fsp.utimes(this.abs(rel), when, when).catch(() => {});
    const id = Number(this.insert({ rel, name, size, hash, date, meta, sessionId, who }));
    // The bytes were compared a moment ago and the file only moved since, so this copy starts out proven.
    this.db.run('UPDATE media SET proof=?,proved_at=? WHERE id=?', await markOf(this.abs(rel)), Date.now(), id);
    this.enqueue(id);
    return id;
  }
  insert({ rel, name, size, hash, date, meta, sessionId, who = 1 }) {
    return this.db.run(`INSERT INTO media(profile_id,rel_path,name,kind,size,hash,taken_at,date_source,width,height,duration,lat,lon,camera,session_id,imported_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, who, rel, name, kindOf(name), size, hash, date.at, date.source, meta.width ?? null, meta.height ?? null,
      meta.duration ?? null, meta.lat ?? null, meta.lon ?? null, meta.camera ?? null, sessionId ?? null, now()).lastInsertRowid;
  }

  // ---- proof that a laptop copy is whole ----
  // Reading every byte takes long, so it is done ahead of time. The result counts for two weeks, and only while the
  // file is exactly as it was then; otherwise it is read again. Returns true only for a healthy copy.
  async healthy(m, { onBytes } = {}) {
    const f = this.abs(m.rel_path), mark = await markOf(f); if (!mark) return false;
    const p = this.db.get('SELECT proof,proved_at at FROM media WHERE id=?', m.id ?? m.media_id), age = Date.now() - (p?.at || 0);
    if (p?.proof === mark && age >= 0 && age < PROOF_DAYS * 864e5) return true;
    return this.prove(m.id ?? m.media_id, f, m.hash, onBytes);
  }
  async prove(id, f, hash, onBytes) {
    const before = await markOf(f), ok = !!before && await hashFile(f, onBytes).catch(() => null) === hash && await markOf(f) === before;
    if (!this.closed) this.db.run('UPDATE media SET proof=?,proved_at=? WHERE id=?', ok ? before : '', Date.now(), id); return ok;
  }
  // Copies whose original is still on a phone and that were not read lately, checked quietly while nothing else happens.
  async proveAhead(signal, { days = PROOF_DAYS - 4, pause = 0 } = {}) {
    let n = 0, bad = 0;
    for (const r of this.db.all(`SELECT id,rel_path,hash FROM media m WHERE trashed_at IS NULL AND (proof IS NULL OR proved_at<?)
      AND EXISTS(SELECT 1 FROM phone_items p WHERE p.media_id=m.id AND p.deleted_at IS NULL) ORDER BY size DESC`, Date.now() - days * 864e5)) {
      if (signal?.aborted || this.closed) break;
      const stop = () => { if (signal?.aborted || this.closed) throw new Error('STOPPED'); };
      const f = this.abs(r.rel_path), mark = await markOf(f); let hash; try { hash = mark && await hashFile(f, stop); } catch (e) { if (e.message === 'STOPPED') break; hash = null; }
      if (this.closed) break; const ok = !!mark && hash === r.hash && await markOf(f) === mark; if (this.closed) break;
      this.db.run('UPDATE media SET proof=?,proved_at=? WHERE id=?', ok ? mark : '', Date.now(), r.id); n++; if (!ok) bad++;
      if (pause) await new Promise(ok2 => setTimeout(ok2, pause));
    }
    return { checked: n, bad };
  }

  // ---- thumbnails ----
  enqueue(id) { this.queue.push(id); this.pump(); }
  resumeThumbs() { for (const r of this.db.all('SELECT id FROM media WHERE thumb=0 ORDER BY taken_at DESC')) this.queue.push(r.id); this.pump(); }
  pump() {
    while (!this.closed && this.active < 3 && this.queue.length) {
      const id = this.queue.shift(); this.active++;
      this.makeThumb(id).catch(() => { if (!this.closed) this.db.run('UPDATE media SET thumb=2 WHERE id=?', id); })
        .finally(() => { this.active--; if (!this.closed) { const r = this.db.get('SELECT taken_at at,kind,thumb FROM media WHERE id=? AND trashed_at IS NULL', id); this.emit('thumb', { id, left: this.queue.length + this.active, at: r?.at, kind: r?.kind, ok: r?.thumb === 1 }); this.pump(); } if (!this.active && !this.queue.length) this.idle?.(); });
    }
  }
  whenIdle() { return !this.active && !this.queue.length ? Promise.resolve() : new Promise(r => { this.idle = r; }); }
  heicToJpeg(src, dest) {
    if (!this.worker) {
      this.worker = new Worker(path.join(__dirname, 'heic-worker.js')); this.worker.unref();
      this.worker.on('message', m => { const j = this.heicJobs.get(m.id); this.heicJobs.delete(m.id); m.error ? j.reject(new Error(m.error)) : j.resolve(m); });
      this.worker.on('error', e => { for (const j of this.heicJobs.values()) j.reject(e); this.heicJobs.clear(); this.worker = null; });
    }
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => { this.heicJobs.set(id, { resolve, reject }); this.worker.postMessage({ id, src, dest }); });
  }
  async makeThumb(id) {
    const r = this.row(id); if (!r) return;
    const src = this.abs(r.rel_path), dest = this.thumbPath(id);
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    let input = src, { width, height } = r;
    if (isHeic(r.name)) { const d = await this.heicToJpeg(src, this.previewPath(id)); input = this.previewPath(id); width = d.width; height = d.height; }
    let img = null;
    if (r.kind === 'photo') try { img = await sharp(input, { failOn: 'none' }).rotate().resize(900, 480, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(); } catch { /* try Windows */ }
    if (!img) { const png = await this.shellThumb?.(src); if (!png) throw new Error('No thumbnail'); img = await sharp(png).webp({ quality: 80 }).toBuffer(); }
    if (!width) { const m = await sharp(img).metadata(); width = m.width; height = m.height; }
    const px = await sharp(img).resize(1, 1).removeAlpha().raw().toBuffer();
    await fsp.writeFile(dest, img);
    if (!this.closed) this.db.run('UPDATE media SET thumb=1,width=?,height=?,color=? WHERE id=?', width, height, '#' + px.subarray(0, 3).toString('hex'), id);
  }

  // ---- reading ----
  timeline() {
    // Photos that only ever came from a folder or a memory card, not from a phone.
    const local = new Set(this.db.all("SELECT media_id id FROM phone_items WHERE media_id IS NOT NULL GROUP BY media_id HAVING MIN(device LIKE 'folder:%')=1").map(r => r.id));
    const tags = this.folderNames();
    return this.db.all(`SELECT m.id,m.taken_at,m.kind,m.width,m.height,m.favorite,m.duration,m.name,m.size,m.color,m.thumb,m.session_id,m.profile_id,m.hidden,
      (SELECT l.id FROM media l WHERE l.live_of=m.id AND l.trashed_at IS NULL LIMIT 1) live,m.date_source='guess' undated,CASE m.date_source WHEN 'month' THEN 1 WHEN 'year' THEN 2 ELSE 0 END rough,
      CASE WHEN m.date_source='guess' THEN (SELECT COALESCE((SELECT f.name FROM phones f WHERE f.device=p.device),'')||'|'||p.path FROM phone_items p WHERE p.media_id=m.id LIMIT 1) END origin
      FROM media m WHERE m.trashed_at IS NULL AND m.live_of IS NULL ORDER BY m.taken_at DESC, rough, m.id DESC`)
      .map(r => [r.id, r.taken_at, r.kind === 'video' ? 1 : 0, r.width || 4, r.height || 3, r.favorite, r.duration, r.name, r.size, r.color, r.thumb, r.live, r.session_id, r.profile_id, ...(r.undated || r.hidden || r.rough || tags.has(r.id) ? [r.undated, r.undated ? this.place(r.origin) : '', r.hidden, local.has(r.id) ? 1 : 0, tags.get(r.id) || '', r.rough] : [])]);
  }
  /** The names of the folders each photo was imported from, outermost first, one per line. A photo found in two folders has the names of both. */
  folderNames() {
    const out = new Map(), seen = new Map();
    for (const r of this.db.all("SELECT p.media_id id,p.path,p.device,f.name FROM phone_items p LEFT JOIN phones f ON f.device=p.device WHERE p.media_id IS NOT NULL AND p.device LIKE 'folder:%'")) {
      const cut = Math.max(r.path.lastIndexOf('\\'), r.path.lastIndexOf('/')), key = r.device + '|' + (cut < 0 ? '' : r.path.slice(0, cut)); let t = seen.get(key);
      if (t === undefined) { t = [...new Set([r.name || path.win32.basename(r.device.slice(7)), ...(cut < 0 ? [] : r.path.slice(0, cut).split(/[\\/]/))].filter(x => x && x !== '.' && !/^[a-z]:\\?$/i.test(x)))].join('\n'); seen.set(key, t); }
      const had = out.get(r.id); out.set(r.id, had && had !== t ? [...new Set((had + '\n' + t).split('\n'))].filter(Boolean).join('\n') : t);
    }
    return out;
  }
  // "Holidays / Goa": the folder a photo without a date came from, which is the best clue there is about it.
  place(origin) { const [name, ...rest] = String(origin || '').split('|'), dir = path.win32.dirname(rest.join('|').replace(/\//g, '\\')).split('\\').filter(x => x && x !== '.'); return [name, ...dir].filter(Boolean).join(' / ') || 'Library folder'; }
  /**
   * day: 'YYYY-MM-DD', or 'YYYY-MM' or 'YYYY' when no more is known, or null to trust the date each file carries.
   * The photos then join the timeline. Returns what was there before, for undoDate.
   */
  setDate(ids, day) {
    const was = []; for (const id of ids) was.push(...this.db.all('SELECT id,taken_at,date_source FROM media WHERE id=?1 OR live_of=?1', Number(id)).map(r => [r.id, r.taken_at, r.date_source]));
    if (day !== null) {
      const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(day), t = m && `${m[1]}-${m[2] || '01'}-${m[3] || '01'}T${m[3] ? '12' : '00'}:00:00`, d = t && new Date(t);
      if (!d || isNaN(d) || d.getDate() !== +(m[3] || 1) || +m[1] < 1826 || d > new Date()) throw new Error('Choose a date that is not in the future.');
      this.each(ids, id => this.db.run('UPDATE media SET taken_at=?2,date_source=?3 WHERE id=?1 OR live_of=?1', id, t, m[3] ? 'manual' : m[2] ? 'month' : 'year'));
    }
    else this.each(ids, id => this.db.run("UPDATE media SET date_source='file' WHERE (id=?1 OR live_of=?1) AND date_source='guess'", id));
    return was;
  }
  undoDate(was) { this.db.tx(() => { for (const [id, at, source] of was) this.db.run('UPDATE media SET taken_at=?,date_source=? WHERE id=?', String(at), String(source), Number(id)); }); }
  /** Where the photos of one year were taken. */
  spots(year) { return this.db.all("SELECT id,lat,lon FROM media WHERE lat IS NOT NULL AND lon IS NOT NULL AND NOT (lat=0 AND lon=0) AND trashed_at IS NULL AND live_of IS NULL AND hidden=0 AND taken_at LIKE ?", `${Number(year)}-%`).map(r => [r.id, r.lat, r.lon]); }
  undatedIn(session) { return this.db.get("SELECT COUNT(*) n FROM media WHERE session_id=? AND date_source='guess' AND trashed_at IS NULL AND live_of IS NULL", session).n; }
  info(id) {
    const r = this.row(id); if (!r) return null;
    return { ...r, path: this.abs(r.rel_path), albums: this.db.all('SELECT a.id,a.name FROM albums a JOIN album_media x ON x.album_id=a.id WHERE x.media_id=?', id), folders: this.db.all("SELECT p.path,p.device,p.deleted_at gone,(SELECT f.name FROM phones f WHERE f.device=p.device) name FROM phone_items p WHERE p.media_id=? AND p.device LIKE 'folder:%' ORDER BY p.path", id).map(p => ({ path: path.win32.join(p.name || p.device.slice(7), p.path), gone: !!p.gone })) };
  }
  trash() {
    return this.db.all('SELECT id,name,kind,size,width,height,trashed_at,color,thumb,phone_deleted_at FROM media WHERE trashed_at IS NOT NULL AND live_of IS NULL ORDER BY trashed_at DESC');
  }
  albums() {
    return this.db.all(`SELECT a.id,a.name,COUNT(m.id) count,MAX(m.id) cover FROM albums a LEFT JOIN album_media x ON x.album_id=a.id
      LEFT JOIN media m ON m.id=x.media_id AND m.trashed_at IS NULL GROUP BY a.id ORDER BY a.name COLLATE NOCASE`);
  }
  albumIds(id) { return this.db.all('SELECT media_id FROM album_media WHERE album_id=?', id).map(r => r.media_id); }
  stats() {
    const byKind = this.db.all('SELECT kind,COUNT(*) count,COALESCE(SUM(size),0) bytes FROM media WHERE trashed_at IS NULL GROUP BY kind');
    const onlyCopy = this.db.get('SELECT COUNT(*) count,COALESCE(SUM(size),0) bytes FROM media WHERE trashed_at IS NULL AND phone_deleted_at IS NOT NULL');
    const s = fs.statfsSync(this.root);
    return { root: this.root, byKind, onlyCopy, free: Number(s.bavail) * Number(s.bsize), total: Number(s.blocks) * Number(s.bsize), sessions: this.db.all('SELECT * FROM sessions ORDER BY id DESC LIMIT 20'),
      cleanups: this.db.all('SELECT * FROM cleanups ORDER BY id DESC LIMIT 20'), backup: this.setting('backup') };
  }
  setting(key, value) {
    if (value === undefined) { const r = this.db.get('SELECT value FROM settings WHERE key=?', key); return r ? JSON.parse(r.value) : null; }
    this.db.run('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(value));
  }

  // ---- people and their phones ----
  people() { return this.db.all('SELECT p.id,p.name,p.color,p.shared,COUNT(m.id) count FROM profiles p LEFT JOIN media m ON m.profile_id=p.id AND m.trashed_at IS NULL AND m.live_of IS NULL GROUP BY p.id ORDER BY p.id').map(p => ({ ...p, shared: p.shared == null ? null : !!p.shared })); }
  person(p) {
    const name = String(p.name ?? '').trim().slice(0, 40); if (!name) throw new Error('Type a name.');
    if (this.db.get('SELECT 1 x FROM profiles WHERE name=? COLLATE NOCASE AND id<>?', name, Number(p.id) || 0)) throw new Error('Someone with that name is already here.');
    const color = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : null, shared = typeof p.shared === 'boolean' ? Number(p.shared) : null;
    if (p.id) { this.db.run('UPDATE profiles SET name=?,color=COALESCE(?,color),shared=COALESCE(?,shared) WHERE id=?', name, color, shared, Number(p.id)); return Number(p.id); }
    // The folder is named once and never renamed, so files stay where they are.
    const base = safeName(name.replace(/[\\/]/g, '-').replace(/^\.+/, '') || 'person').toLowerCase(); let folder = base; for (let i = 2; this.db.get('SELECT 1 x FROM profiles WHERE folder=? COLLATE NOCASE', folder); i++) folder = `${base} ${i}`;
    return Number(this.db.run('INSERT INTO profiles(name,folder,color,shared) VALUES(?,?,?,?)', name, folder, color, shared).lastInsertRowid);
  }
  share(id, on) { this.db.run('UPDATE profiles SET shared=? WHERE id=?', on ? 1 : 0, Number(id)); }
  phones() { return this.db.all('SELECT * FROM phones').map(p => ({ ...p, plan: p.plan ? JSON.parse(p.plan) : null })); }
  phone(device) { const p = this.db.get('SELECT * FROM phones WHERE device=?', device); return p ? { ...p, plan: p.plan ? JSON.parse(p.plan) : null } : null; }
  savePhone(device, set) {
    this.db.run('INSERT OR IGNORE INTO phones(device) VALUES(?)', device);
    for (const [k, v] of Object.entries(set)) { if (!['name', 'os', 'plan', 'last_ok', 'last_try', 'error', 'copied', 'waiting', 'mark', 'seen', 'warned'].includes(k)) throw new Error('Unknown field'); this.db.run(`UPDATE phones SET ${k}=? WHERE device=?`, k === 'plan' && v ? JSON.stringify(v) : v ?? null, device); }
  }
  who(device) { return this.db.get('SELECT profile_id p FROM phones WHERE device=?', device)?.p ?? 1; }
  // Hands a phone to someone else. What it already brought goes along, unless another of the first person's phones has it too.
  setOwner(device, id) {
    const to = Number(id), from = this.who(device); if (!this.db.get('SELECT 1 x FROM profiles WHERE id=?', to)) throw new Error('That person is no longer here.');
    this.db.tx(() => {
      this.db.run('INSERT OR IGNORE INTO phones(device) VALUES(?)', device); this.db.run('UPDATE phones SET profile_id=? WHERE device=?', to, device); if (from === to) return;
      this.db.run(`UPDATE media SET profile_id=?1 WHERE profile_id=?2 AND id IN (SELECT media_id FROM phone_items WHERE device=?3 AND profile_id=?2)
        AND id NOT IN (SELECT media_id FROM phone_items WHERE device<>?3 AND profile_id=?2 AND media_id IS NOT NULL) AND hash NOT IN (SELECT hash FROM media WHERE profile_id=?1)`, to, from, device);
      this.db.run('DELETE FROM phone_items WHERE device=? AND profile_id=?', device, to); this.db.run('UPDATE phone_items SET profile_id=? WHERE device=? AND profile_id=?', to, device, from);
    });
  }

  // ---- organising ----
  each(ids, fn) { this.db.tx(() => { for (const id of ids) fn(Number(id)); }); }
  hide(ids, on) { this.each(ids, id => this.db.run('UPDATE media SET hidden=?2 WHERE id=?1 OR live_of=?1', id, on ? 1 : 0)); }
  favorite(ids, on) { this.each(ids, id => this.db.run('UPDATE media SET favorite=? WHERE id=?', on ? 1 : 0, id)); }
  createAlbum(name) { return Number(this.db.run('INSERT INTO albums(profile_id,name,created_at) VALUES(1,?,?)', String(name).trim().slice(0, 80), now()).lastInsertRowid); }
  deleteAlbum(id) { this.db.run('DELETE FROM albums WHERE id=?', id); }
  addToAlbum(album, ids) { this.each(ids, id => this.db.run('INSERT OR IGNORE INTO album_media VALUES(?,?)', album, id)); }
  removeFromAlbum(album, ids) { this.each(ids, id => this.db.run('DELETE FROM album_media WHERE album_id=? AND media_id=?', album, id)); }
  setTrashed(ids, on) { this.each(ids, id => this.db.run('UPDATE media SET trashed_at=? WHERE id=? OR live_of=?', on ? now() : null, id, id)); }
  // Permanently leaves the library; the file itself goes to the Windows Recycle Bin.
  async purge(ids) {
    let n = 0;
    for (const id of ids) for (const r of this.db.all('SELECT * FROM media WHERE (id=? OR live_of=?) AND trashed_at IS NOT NULL ORDER BY live_of IS NULL', id, id)) {
      if (await exists(this.abs(r.rel_path))) await this.recycle(this.abs(r.rel_path));
      this.db.run('DELETE FROM media WHERE id=?', r.id); n++;
      await fsp.rm(this.thumbPath(r.id), { force: true }); await fsp.rm(this.previewPath(r.id), { force: true });
    }
    return n;
  }
  // What was already deleted from the phone may be the last copy, so it never expires by itself.
  purgeExpired(days = 30) {
    const cut = fmt(new Date(Date.now() - days * 864e5));
    return this.purge(this.db.all('SELECT id FROM media WHERE trashed_at IS NOT NULL AND trashed_at<? AND phone_deleted_at IS NULL', cut).map(r => r.id));
  }

  // Indexes files someone put in the library folder by hand, and reports indexed files that vanished.
  async rescan() {
    let added = 0; const missing = [];
    const known = new Set(this.db.all('SELECT rel_path FROM media').map(r => r.rel_path));
    for (const { id: who, folder: sub } of this.db.all('SELECT id,folder FROM profiles')) { const folder = path.join(this.root, sub); if (await exists(folder)) for (const e of await fsp.readdir(folder, { recursive: true, withFileTypes: true })) {
      if (!e.isFile() || !kindOf(e.name)) continue;
      const abs = path.join(e.parentPath, e.name), rel = path.relative(this.root, abs);
      if (known.has(rel)) continue;
      const hash = await hashFile(abs); if (this.byHash(hash, who)) continue;
      const st = await fsp.stat(abs), meta = await readMeta(abs, e.name);
      const date = pickDate({ exif: meta.taken, name: e.name, mtime: fmt(st.mtime), video: kindOf(e.name) === 'video' }); if (date.source === 'file' && path.relative(folder, abs).startsWith(NO_DATE + path.sep)) date.source = 'guess';
      const id = Number(this.insert({ rel, name: e.name, size: st.size, hash, date, meta, who }));
      this.enqueue(id); added++;
    } }
    for (const rel of known) if (!await exists(this.abs(rel))) missing.push(rel);
    return { added, missing: missing.length };
  }

  // Copies everything not yet in `dest`, verifying each file.
  async backup(dest, { onProgress, signal } = {}) {
    const old = path.join(dest, 'Photo Vault Backup'), target = fs.existsSync(old) ? old : path.join(dest, 'Dumpy Backup');
    const rel = path.relative(path.resolve(this.root), path.resolve(target));
    if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel))) throw new Error('Pick a folder outside the library.');
    const rows = this.db.all('SELECT rel_path,size,hash FROM media WHERE trashed_at IS NULL');
    let done = 0, copied = 0; const failed = [];
    for (const r of rows) {
      signal?.throwIfAborted();
      const to = path.join(target, r.rel_path), st = await fsp.stat(to).catch(() => null);
      if (!st || st.size !== r.size) try {
        await fsp.mkdir(path.dirname(to), { recursive: true });
        await fsp.rm(to + '.part', { force: true });
        await pipeline(fs.createReadStream(this.abs(r.rel_path)), fs.createWriteStream(to + '.part'));
        if (await hashFile(to + '.part') !== r.hash) throw new Error('Copy did not match');
        await fsp.rename(to + '.part', to); copied++;
      } catch (e) { failed.push({ name: r.rel_path, reason: e.message }); if (e.code === 'ENOSPC') throw new Error('The backup drive is full.'); }
      onProgress?.({ done: ++done, total: rows.length, name: path.basename(r.rel_path) });
    }
    await fsp.mkdir(target, { recursive: true });
    const snap = path.join(target, 'library.db'); await fsp.rm(snap, { force: true });
    this.db.raw.prepare('VACUUM INTO ?').run(snap);
    if (!failed.length) this.setting('backup', { at: now(), dest: target, files: rows.length });
    return { copied, total: rows.length, failed };
  }
  async close() { this.closed = true; this.queue = []; await this.worker?.terminate(); this.db.close(); }
}
module.exports = { Library, hashFile, markOf, exists, now, safeName };
