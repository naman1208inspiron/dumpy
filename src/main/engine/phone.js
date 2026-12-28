const fs = require('node:fs'), fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashFile, exists, now } = require('./library');
const { kindOf } = require('./metadata');
const { pickDate } = require('./dates');
const { whatOf, wants } = require('./schedule');

const MB = 1 << 20;
const idOf = f => crypto.createHash('sha1').update(f.path).digest('hex').slice(0, 16);
const dateOf = (f, kind) => pickDate({ embedded: f.authored, name: f.name, mtime: f.mtime, video: kind === 'video' }).at;
// Estimates time left. Each file costs a fixed moment plus time per byte; fitting both keeps the
// estimate honest when a few huge videos are followed by thousands of small photos.
class Pace {
  constructor() { this.t = Date.now(); this.n = this.x = this.y = this.xx = this.xy = 0; this.marks = [[this.t, 0]]; }
  file(bytes) {
    const t = Date.now(), y = (t - this.t) / 1000, x = bytes / MB; this.t = t;
    for (const k of ['n', 'x', 'y', 'xx', 'xy']) this[k] *= 0.985;
    this.n++; this.x += x; this.y += y; this.xx += x * x; this.xy += x * y;
  }
  speed(bytes) {
    const t = Date.now(), m = this.marks; if (t - m.at(-1)[0] > 500) m.push([t, bytes]); while (m.length > 2 && t - m[0][0] > 15000) m.shift();
    const s = (t - m[0][0]) / 1000; return s > 1 ? Math.max(0, bytes - m[0][1]) / s : 0;
  }
  left(bytes, files) {
    if (this.n < 3 && this.y < 5) return null;
    const mb = Math.max(0, bytes) / MB, d = this.n * this.xx - this.x * this.x; let perMb = d > 1e-6 ? (this.n * this.xy - this.x * this.y) / d : 0, each = (this.y - perMb * this.x) / this.n;
    if (perMb <= 0 || each < 0) { perMb = this.x ? this.y / this.x : 0; each = 0; }
    return perMb * mb + each * Math.max(0, files);
  }
}

// Everything that touches a phone: scan, import, and the guarded delete.
class PhoneEngine {
  constructor(library, emit = () => {}) { this.lib = library; this.emit = emit; this.scans = new Map(); this.live = new Map(); this.scanned = new Map(); this.large = { video: 50e6, photo: 8e6, huge: 1e9 }; }
  // Long videos and large photos fill a phone, so they are copied first.
  heavy(p) { return p.size >= this.large[kindOf(p.name) === 'video' ? 'video' : 'photo']; }
  // Photos, videos or only big videos: what the person wants from this phone. A Live Photo counts as a photo, with its motion.
  chosen(device) { const what = whatOf(this.lib.phone(device)?.plan); return what === 'all' ? null : i => wants(what, i.kind, i.size); }

  // The files are also published one by one in this.live, so copying can start before the scan has finished.
  async scan(device, adapter, signal) {
    const live = { files: [], done: false, error: null, waiters: [], at: 0 }; this.live.set(device, live);
    const wake = () => { for (const w of live.waiters.splice(0)) w(); };
    const twins = adapter.samePaths ? this.twins(device) : null; // Wi-Fi only; the cable path stays as it was
    const years = {}; let bytes = 0, pick = null, best = -1, last = 0, latest = {};
    const tell = force => { if (!force && Date.now() - last < 200) return; last = Date.now(); this.emit('scan', { device, count: live.files.length, bytes, years, folder: latest.folder, pick }); if (Date.now() - live.at > 3000) { live.at = Date.now(); best = -1; } };
    const onItems = items => {
      if (twins) this.recognise(device, twins, items);
      for (const f of items) {
        const kind = kindOf(f.name); if (!kind) continue;
        f.size = Number(f.size); f.mtime = f.mtime || ''; live.files.push(f); bytes += f.size;
        const at = dateOf(f, kind), y = at.slice(0, 4); years[y] = (years[y] || 0) + 1;
        // Offer the person a real memory now and then: camera photos, older ones first.
        const score = kind !== 'photo' || /screenshot|whatsapp|download|sticker/i.test(f.path) ? 0 : 1 + Math.min(9, new Date().getFullYear() - y) + Math.random() * 4;
        if (score > best) { best = score; pick = { id: idOf(f), at, kind }; }
      }
      wake(); tell();
    };
    try {
      const summary = await adapter.scan({ signal, onItems, onProgress: p => { latest = p; tell(); } });
      tell(true);
      const items = this.group(live.files).map(g => this.item(g));
      this.refresh(device, items); this.scans.set(device, new Map(items.map(i => [i.id, i])));
      const at = now(), failedFolders = summary?.failedFolders || 0; await this.save(device, at, failedFolders);
      return { items: items.map(this.publicItem), failedFolders, at };
    } catch (e) { live.error = signal?.aborted ? 'STOPPED' : e.message; throw e; } finally { live.done = true; wake(); }
  }
  // A Live Photo is one picture: the still and its short video are listed, copied and deleted together.
  group(files) {
    const groups = new Map(), out = [];
    for (const f of files) {
      const key = f.path.slice(0, f.path.length - path.extname(f.path).length).toLowerCase();
      if (!groups.has(key)) groups.set(key, []); groups.get(key).push(f);
    }
    for (const g of groups.values()) {
      const still = g.filter(f => /\.(heic|heif|jpe?g)$/i.test(f.name)), mov = g.filter(f => /\.mov$/i.test(f.name));
      const live = still.length === 1 && mov.length === 1;
      if (live) out.push([still[0], mov[0]]);
      for (const f of g) if (!live || (f !== still[0] && f !== mov[0])) out.push([f]);
    }
    return out;
  }
  // A few new files, reported by the phone itself, join the last scan without going through everything again.
  async merge(device, files) {
    const scan = this.current(device), items = this.group(files.filter(f => kindOf(f.name)).map(f => ({ ...f, size: Number(f.size) }))).map(g => this.item(g));
    this.refresh(device, items); for (const i of items) scan.set(i.id, i); await this.save(device, this.scanned.get(device)?.at || now(), this.scanned.get(device)?.failedFolders); return items.filter(i => i.state === 'new').map(i => i.id);
  }
  // The last scan is remembered, so the next time the phone is plugged in there is something to show at once.
  scanFile(device) { return path.join(this.lib.vault, 'scans', crypto.createHash('sha1').update(device).digest('hex') + '.json'); }
  async save(device, at, failedFolders = 0) {
    const files = [...this.scans.get(device).values()].flatMap(i => i.parts), f = this.scanFile(device);
    this.scanned.set(device, { at, failedFolders });
    try { await fsp.mkdir(path.dirname(f), { recursive: true }); await fsp.writeFile(f + '.part', JSON.stringify({ v: 1, at, failedFolders, files })); await fsp.rename(f + '.part', f); } catch { /* only a convenience */ }
  }
  async remembered(device) {
    if (!this.scans.has(device)) {
      let s; try { s = JSON.parse(await fsp.readFile(this.scanFile(device), 'utf8')); } catch { return null; }
      if (s.v !== 1 || this.scans.has(device)) return this.scans.has(device) ? this.remembered(device) : null;
      this.scans.set(device, new Map(this.group(s.files).map(g => { const i = this.item(g); return [i.id, i]; }))); this.scanned.set(device, { at: s.at, failedFolders: s.failedFolders });
    }
    const items = [...this.scans.get(device).values()]; this.refresh(device, items);
    return { items: items.map(this.publicItem), ...this.scanned.get(device) };
  }
  // One file, from the finished scan or from the one still running.
  // The same phone looks like a different device over Wi-Fi. A file already copied over the cable is recognised by
  // folder, name, size and time, so it is not copied twice. Before deleting, contents are compared as well.
  twins(device) {
    const m = new Map();
    for (const r of this.lib.db.all('SELECT path,size,mtime,media_id FROM phone_items WHERE profile_id=? AND device<>? AND media_id IS NOT NULL', this.lib.who(device), device)) {
      const k = `${r.size}|${r.path.split('\\').pop().toLowerCase()}`; if (!m.has(k)) m.set(k, []); m.get(k).push(r);
    }
    return m;
  }
  recognise(device, twins, items) {
    const hit = [];
    for (const f of items) {
      const p = f.path.toLowerCase(), list = twins.get(`${Number(f.size)}|${p.split('\\').pop()}`); if (!list) continue;
      // Over the cable the path starts with the storage's own name; the clock may differ by whole quarter hours (time zones).
      const same = list.find(r => { const q = r.path.toLowerCase(); if (q !== p && !q.endsWith('\\' + p)) return false; const d = Math.abs(new Date(r.mtime) - new Date(f.mtime)) / 1000 % 900; return d <= 2 || d >= 898; });
      if (same && !this.link(device, { ...f, size: Number(f.size) })) hit.push([f, same.media_id]);
    }
    if (hit.length) this.lib.db.tx(() => { for (const [f, id] of hit) this.remember(device, { ...f, size: Number(f.size) }, id); });
  }
  remember(device, p, id) {
    this.lib.db.run(`INSERT INTO phone_items(profile_id,device,path,size,mtime,media_id) VALUES(?,?,?,?,?,?)
      ON CONFLICT DO UPDATE SET size=excluded.size,mtime=excluded.mtime,media_id=excluded.media_id,deleted_at=NULL`, this.lib.who(device), device, p.path, p.size, p.mtime, id); this.onSafe?.(device, p);
  }
  // Over Wi-Fi the phone can say what a file contains without sending it. Returns the healthy laptop copy, if there is one.
  async already(device, adapter, p, sizes, signal) {
    if (!sizes?.has(p.size)) return null; const m = this.lib.byHash(await adapter.hash(p, { signal }), this.lib.who(device)); if (!m) return null;
    const f = this.lib.abs(m.rel_path); return await exists(f) && await hashFile(f) === m.hash ? m : null;
  }
  find(device, id) {
    const i = this.scans.get(device)?.get(id); if (i) return i;
    const f = this.live.get(device)?.files.find(x => idOf(x) === id); return f && this.item([f]);
  }
  item(parts) {
    const f = parts[0], dir = path.win32.dirname(f.path.replace(/\//g, '\\'));
    return { id: idOf(f), name: f.name, folder: dir, size: parts.reduce((s, p) => s + p.size, 0),
      kind: kindOf(f.name), live: parts.length === 2, at: dateOf(f, kindOf(f.name)), parts };
  }
  publicItem(i) { const { parts, ...rest } = i; return rest; }
  link(device, p) {
    return this.lib.db.get(`SELECT p.media_id,m.trashed_at,m.rel_path,m.hash FROM phone_items p LEFT JOIN media m ON m.id=p.media_id
      WHERE p.profile_id=? AND p.device=? AND p.path=? AND p.size=? AND p.mtime=?`, this.lib.who(device), device, p.path, p.size, p.mtime);
  }
  // state: safe = verified copy on the laptop, new = not copied, removed = copied earlier but you removed it from the library
  // A long list is read in one go: asking thousands of times would hold up the window, and every click with it.
  refresh(device, items) {
    let one = p => this.link(device, p);
    if (items.length > 40) {
      const m = new Map(), key = p => `${p.path}|${Number(p.size)}|${p.mtime}`;
      for (const r of this.lib.db.all('SELECT p.path,p.size,p.mtime,p.media_id,m.trashed_at FROM phone_items p LEFT JOIN media m ON m.id=p.media_id WHERE p.profile_id=? AND p.device=?', this.lib.who(device), device)) m.set(key(r), r);
      one = p => m.get(key(p));
    }
    for (const i of items) {
      const l = i.parts.map(one);
      i.state = l.every(x => x && x.media_id && !x.trashed_at) ? 'safe' : l.some(x => !x) ? 'new' : 'removed';
      i.mediaId = l[0]?.media_id ?? null;
    }
  }
  // Folders the person chose to leave out of backups of this phone.
  skips(device) { return new Set(this.lib.phone(device)?.plan?.skip || []); }
  /** Which new files of a folder the library already has under another name or in another folder, for each person: { id: { photos, videos, bytes } }. */
  async owned(device, adapter, { signal, onProgress } = {}) {
    const have = new Map(), sizes = new Set(); for (const m of this.lib.db.all('SELECT profile_id who,size,hash,rel_path FROM media')) { sizes.add(m.size); const l = have.get(m.hash); l ? l.push(m) : have.set(m.hash, [m]); }
    const items = this.fresh(device).map(id => this.find(device, id)).filter(i => i.parts.every(p => sizes.has(p.size))), total = items.reduce((n, i) => n + i.size, 0), out = {}; let done = 0, told = 0;
    for (const i of items) {
      signal?.throwIfAborted(); let who = null;
      for (const p of i.parts) { const h = await adapter.hash(p, { signal, onBytes: n => { done += n; if (Date.now() - told > 150) { told = Date.now(); onProgress?.({ done, total }); } } }).catch(e => { signal?.throwIfAborted(); return null; }); const l = h && have.get(h); if (!l) { who = null; break; } const s = new Set(l.filter(m => fs.existsSync(this.lib.abs(m.rel_path))).map(m => m.who)); who = who ? new Set([...who].filter(x => s.has(x))) : s; }
      for (const w of who || []) { const o = out[w] ||= { photos: 0, videos: 0, bytes: 0 }; o[i.kind === 'video' ? 'videos' : 'photos']++; o.bytes += i.size; }
    }
    return out;
  }
  fresh(device) { const s = [...this.current(device).values()], skip = this.skips(device), want = this.chosen(device); this.refresh(device, s); return s.filter(i => i.state === 'new' && !skip.has(i.folder) && (!want || want(i))).map(i => i.id); }
  async folders(device) {
    if (!this.scans.has(device) && !await this.remembered(device)) return []; const all = [...this.scans.get(device).values()], m = new Map(); this.refresh(device, all);
    for (const i of all) { const f = m.get(i.folder) || { name: i.folder, count: 0, bytes: 0, fresh: 0 }; f.count++; f.bytes += i.size; if (i.state === 'new') f.fresh++; m.set(i.folder, f); }
    return [...m.values()].sort((a, b) => b.count - a.count);
  }
  current(device) { const s = this.scans.get(device); if (!s) throw new Error('Scan the phone first.'); return s; }
  states(device) { const s = [...this.current(device).values()]; this.refresh(device, s); return s.map(i => [i.id, i.state, i.mediaId]); }

  // Copies the given items, or with `stream` everything a scan has found and is still finding.
  // The next file comes over the cable while the previous one is being checked on disk.
  async import(device, adapter, ids, { label, signal, restore = false, stream = false, loose = false } = {}) {
    const live = stream ? this.live.get(device) : null; if (stream && !live) throw new Error('Scan the phone first.');
    let list = [], seen = 0, skipped = 0, total = 0, totalFiles = 0; const want = restore ? null : this.chosen(device);
    // Large files go first. While a scan still runs the largest wait for its end, because one of them can hold up the cable for minutes.
    const line = () => { const l = []; let at = 0; return { put: p => l.push(p), take: () => l[at++], any: () => at < l.length }; }, big = line(), rest = line(), huge = line(), again = line(), first = { files: 0, total: 0 };
    const add = p => { total += p.size; totalFiles++; const h = this.heavy(p); if (h) first.total++; (h && live && !live.done && p.size > this.large.huge ? huge : h ? big : rest).put(p); };
    if (!stream) {
      const scan = this.current(device); list = ids.map(id => scan.get(id)).filter(Boolean); this.refresh(device, list);
      const todo = list.filter(i => i.state === 'new' || (restore && i.state === 'removed')).filter(i => !want || want(i)); skipped = list.length - todo.length;
      todo.flatMap(i => i.parts).forEach(add);
      // Files that are here already under another name or folder will not be copied, so they need no room.
      const have = adapter.known ? todo.flatMap(i => i.parts).reduce((n, p) => { const h = adapter.known(p); return n + (h && this.lib.byHash(h, this.lib.who(device)) ? p.size : 0); }, 0) : 0;
      if (await this.room() < total - have) throw new Error('NO_SPACE');
    }
    const skip = this.skips(device), out = p => skip.size && skip.has(path.win32.dirname(p.path.replace(/\//g, '\\')));
    // A .mov may be half of a Live Photo, which only the finished scan can tell. With a choice made, it waits for that.
    const absorb = () => { while (live && seen < live.files.length) { const p = live.files[seen++]; if (out(p) || (want && (/\.mov$/i.test(p.name) || !want({ kind: kindOf(p.name), size: p.size })))) continue; if (this.link(device, p)) { skipped++; continue; } add(p); } };
    const next = async () => {
      for (;;) {
        absorb(); const over = !live || live.done, l = over && huge.any() ? huge : big.any() ? big : rest.any() ? rest : over ? again : null; if (l) return l.take() || null;
        await new Promise((ok, no) => { live.waiters.push(ok); signal?.addEventListener('abort', () => no(signal.reason), { once: true }); });
      }
    };
    const db = this.lib.db;
    const session = Number(db.run("INSERT INTO sessions(profile_id,device,started_at,status) VALUES(?,?,?,'running')", this.lib.who(device), label || device, now()).lastInsertRowid);
    const r = { session, copied: 0, duplicates: 0, failed: [], bytes: 0, skipped: 0, status: 'done' };
    const pace = new Pace(); let before = 0, lastEmit = 0, pulled = 0, fatal = null; const checks = [], retried = new Set();
    const sizes = adapter.hash ? new Set(db.all('SELECT DISTINCT size FROM media WHERE profile_id=?', this.lib.who(device)).map(x => x.size)) : null;
    const tick = (n, name, force) => {
      if (!force && Date.now() - lastEmit < 150) return; lastEmit = Date.now(); absorb();
      const bytes = before + n, counting = !!live && !live.done;
      this.emit('import', { files: r.copied + r.duplicates + r.failed.length, totalFiles, bytes, total, speed: pace.speed(bytes), eta: counting ? null : pace.left(total - bytes, totalFiles - pulled), counting, name, first: { ...first } });
    };
    const over = p => { if (this.heavy(p)) first.files++; };
    const fail = (p, e) => {
      // The phone can refuse a file while it is busy being scanned; such a file gets one more try at the end.
      if (stream && !retried.has(p)) { retried.add(p); again.put(p); before -= p.size; pulled--; return; }
      over(p); r.failed.push({ name: p.name, path: p.path, reason: e.message });
    };
    const done = async p => { await Promise.all(checks.splice(0)); if (fatal) throw fatal; return p; };
    try {
      for (;;) {
        let p = await next(); if (!p) { await done(); if (!(p = await next())) break; }
        signal?.throwIfAborted(); if (fatal) throw fatal; tick(0, p.name, true);
        const tmp = path.join(this.lib.incoming, crypto.randomUUID() + '.part'); let got;
        try {
          const have = await this.already(device, adapter, p, sizes, signal);
          if (have) { if (restore && have.trashed_at) this.lib.setTrashed([have.id], false); this.settleDate(have, p, loose); this.remember(device, p, have.id); r.duplicates++; r.bytes += p.size; total -= p.size; pulled++; over(p); tick(0, p.name); continue; }
          if (stream && await this.room() < p.size) throw new Error('NO_SPACE');
          got = await adapter.pull(p, tmp, { signal, onBytes: b => tick(b, p.name) });
        } catch (e) {
          await fsp.rm(tmp, { force: true }).catch(() => {});
          if (signal?.aborted || e.message === 'DEVICE_GONE' || e.message === 'NO_SPACE') throw e;
          if (e.code === 'ENOSPC') throw new Error('NO_SPACE');
          before += p.size; pulled++; fail(p, e); continue;
        }
        before += p.size; pulled++; pace.file(p.size); tick(0, p.name);
        // Checks run one after another, so two identical photos can never race each other into the library.
        const prev = checks.at(-1);
        checks.push((async () => {
          await prev;
          try { const s = await this.store(device, p, tmp, got, session, restore, loose); s.duplicate ? r.duplicates++ : r.copied++; r.bytes += p.size; over(p); }
          catch (e) { if (e.code === 'ENOSPC') fatal = new Error('NO_SPACE'); else fail(p, e); }
        })());
        while (checks.length > 3) await checks.shift();
      }
      if (live?.error) r.partialScan = true;
    } catch (e) {
      r.status = signal?.aborted ? 'paused' : 'interrupted'; r.error = signal?.aborted ? null : e.message;
    } finally {
      await Promise.all(checks); r.skipped = skipped;
      const pairs = (live ? this.group(live.files).filter(g => g.length === 2) : list.filter(i => i.live).map(i => i.parts));
      for (const [a, b] of pairs) { const x = this.link(device, a)?.media_id, y = this.link(device, b)?.media_id; if (x && y && x !== y) db.run('UPDATE media SET live_of=? WHERE id=? AND live_of IS NULL', x, y); }
      db.run('UPDATE sessions SET ended_at=?,status=?,copied=?,duplicates=?,failed=?,bytes=? WHERE id=?', now(), r.status, r.copied, r.duplicates, r.failed.length, r.bytes, session);
    }
    return r;
  }
  async room() { const d = await fsp.statfs(this.lib.root); return Number(d.bavail) * Number(d.bsize) - 500 * MB; }
  settleDate(m, p, loose) {
    if (loose || !['guess', 'month', 'year'].includes(m.date_source)) return; const d = pickDate({ embedded: p.authored, name: p.name, mtime: p.mtime, video: m.kind === 'video' });
    if (d.source !== 'unknown' && (m.date_source === 'guess' || d.at.startsWith(m.taken_at.slice(0, m.date_source === 'year' ? 4 : 7)))) this.lib.db.run('UPDATE media SET taken_at=?,date_source=? WHERE id=?', d.at, d.source, m.id);
  }
  // Checks a finished transfer and moves it into the library.
  async store(device, p, tmp, got, sessionId, restore, loose) {
    const db = this.lib.db;
    try {
      if (got.size !== p.size) throw new Error(`Only ${got.size} of ${p.size} bytes arrived`);
      // Hash what actually landed on disk and compare it with what left the phone.
      if (await hashFile(tmp) !== got.sha256) throw new Error('The copy did not match the original');
      const dup = this.lib.byHash(got.sha256, this.lib.who(device)); let id;
      if (dup && await exists(this.lib.abs(dup.rel_path)) && await hashFile(this.lib.abs(dup.rel_path)) === dup.hash) {
        id = dup.id; if (restore && dup.trashed_at) this.lib.setTrashed([id], false);
        // A phone knows when its files were made, so it can settle a date that a folder left open.
        this.settleDate(dup, p, loose);
      } else if (dup) {
        // The indexed file was lost or damaged; put this good copy in its place.
        const to = this.lib.abs(dup.rel_path); await fsp.mkdir(path.dirname(to), { recursive: true });
        await fsp.rm(to, { force: true }); await fsp.rename(tmp, to); id = dup.id;
        if (restore && dup.trashed_at) this.lib.setTrashed([id], false);
      } else id = await this.lib.adopt(tmp, { ...p, size: got.made ?? p.size, hash: got.sha256, sessionId, who: this.lib.who(device), loose });
      this.remember(device, p, id);
      return { id, duplicate: !!dup };
    } finally { await fsp.rm(tmp, { force: true }); }
  }

  // Deleting over Wi-Fi. Android asks the person on the phone, so files go in groups with one question each.
  // Stricter than the cable: the phone's own copy is read too, and must match the laptop's byte for byte.
  async cleanTogether(device, adapter, ids, { label, signal }) {
    const scan = this.current(device), r = { deleted: 0, bytes: 0, kept: [], status: 'done' }, db = this.lib.db, list = ids.map(id => scan.get(id)).filter(Boolean); let done = 0;
    const keep = (i, reason) => { r.kept.push({ id: i.id, name: i.name, reason }); done++; };
    const why = { missing: 'Already gone from the phone', changed: 'Changed on the phone since the backup', refused: 'Not allowed on the phone' };
    try {
      for (let at = 0; at < list.length; at += 1000) {
        const ok = [];
        for (const i of list.slice(at, at + 1000)) {
          signal?.throwIfAborted(); this.emit('clean', { done, total: list.length, bytes: r.bytes, name: i.name }); let bad = null;
          for (const p of i.parts) {
            const l = this.link(device, p); if (!l?.media_id || l.trashed_at) { bad = 'Not backed up on this laptop'; break; }
            const f = this.lib.abs(l.rel_path); if (!await exists(f) || await hashFile(f) !== l.hash) { bad = 'The laptop copy is missing or damaged'; break; }
            try { if (await adapter.hash(p, { signal }) !== l.hash) bad = why.changed; } catch (e) { if (signal?.aborted || e.message === 'DEVICE_GONE' || e.status) throw e; bad = e.message; }
            if (bad) break;
          }
          if (bad) keep(i, bad); else { ok.push(i); done++; }
        }
        if (!ok.length) continue;
        this.emit('clean', { done, total: list.length, bytes: r.bytes, name: '', asking: ok.length });
        const res = await adapter.deleteMany(ok.flatMap(i => i.parts), { signal });
        for (const i of ok) {
          const gone = i.parts.filter(p => res.get(p.uid) === 'deleted');
          for (const p of gone) { const l = this.link(device, p); db.run('UPDATE phone_items SET deleted_at=? WHERE profile_id=? AND device=? AND path=?', now(), this.lib.who(device), device, p.path); db.run('UPDATE media SET phone_deleted_at=? WHERE id=?', now(), l.media_id); r.bytes += p.size; }
          if (gone.length === i.parts.length) { r.deleted++; scan.delete(i.id); } else { const p = i.parts.find(x => !gone.includes(x)); i.parts = i.parts.filter(x => !gone.includes(x)); r.kept.push({ id: i.id, name: i.name, reason: why[res.get(p.uid)] || 'The phone did not answer for this file' }); }
        }
      }
    } catch (e) { r.status = signal?.aborted ? 'stopped' : 'interrupted'; r.error = signal?.aborted ? null : e.message; }
    if (r.deleted) { db.run('INSERT INTO cleanups(profile_id,device,at,files,bytes) VALUES(?,?,?,?,?)', this.lib.who(device), label || device, now(), r.deleted, r.bytes); await this.save(device, this.scanned.get(device)?.at || now(), this.scanned.get(device)?.failedFolders); }
    this.emit('clean', { done, total: list.length, bytes: r.bytes, name: '' }); return r;
  }
  // Deletes from the phone. A file goes only if its laptop copy is present and proven whole: every byte was read and
  // matched, and the file has not changed since. Files go in small groups, and while the phone deletes one group the
  // laptop copies of the next are already being checked.
  async clean(device, adapter, ids, { label, signal } = {}) {
    if (adapter.deleteMany) return this.cleanTogether(device, adapter, ids, { label, signal });
    const scan = this.current(device), r = { deleted: 0, bytes: 0, kept: [], status: 'done' }, db = this.lib.db, who = this.lib.who(device), t0 = Date.now();
    const list = ids.map(id => scan.get(id)).filter(Boolean); let done = 0, told = 0;
    const tell = (name, force) => { if (!force && Date.now() - told < 60) return; told = Date.now(); this.emit('clean', { done, total: list.length, bytes: r.bytes, name }); };
    const WHY = { missing: 'Already gone from the phone', changed: 'Changed on the phone since the backup', refused: 'The phone did not allow it' };
    const check = async group => {
      const ok = [];
      for (const i of group) {
        if (signal?.aborted) break; let why = null; i.sure = [];
        for (const p of i.parts) {
          const l = this.link(device, p);
          if (!l?.media_id || l.trashed_at) { why = 'Not backed up on this laptop'; break; }
          if (!await this.lib.healthy(l)) { why = 'The laptop copy is missing or damaged'; break; }
          i.sure.push(l.media_id);
        }
        ok.push([i, why]);
      }
      return ok;
    };
    const one = async (parts, on) => { for (const p of parts) { signal?.throwIfAborted(); let s; try { s = await adapter.delete(p); } catch (e) { if (e.message === 'DEVICE_GONE') throw e; s = e.message; } on(p, s); } };
    // Finished files are written down in groups; a crash in between only means the next scan finds them gone.
    const settle = (i, got) => {
      let gone = 0, why = null;
      i.parts.forEach((p, n) => {
        const s = got.get(p); if (s == null) { why ||= 'The phone did not answer for this file'; return; }
        // iPhones remove both halves of a Live Photo at once, so a missing second half is expected.
        const fine = s === 'deleted' || (s === 'missing' && n > 0 && got.get(i.parts[0]) === 'deleted');
        if (fine || s === 'missing') { db.run('UPDATE phone_items SET deleted_at=? WHERE profile_id=? AND device=? AND path=?', now(), who, device, p.path); db.run('UPDATE media SET phone_deleted_at=? WHERE id=?', now(), i.sure[n]); }
        if (fine) { gone++; r.bytes += p.size; } else why ||= WHY[s] || s;
      });
      if (gone === i.parts.length) { r.deleted++; scan.delete(i.id); }
      else { if (i.parts.every(p => got.get(p) === 'missing')) scan.delete(i.id); else if (gone) i.parts = i.parts.filter(p => got.get(p) !== 'deleted'); r.kept.push({ id: i.id, name: i.name, reason: why }); }
      delete i.sure;
    };
    try {
      tell('', true); const groups = []; for (let n = 0; n < list.length; n += 60) groups.push(list.slice(n, n + 60));
      let ahead = groups.length ? check(groups[0]) : null; ahead?.catch(() => {});
      for (let g = 0; g < groups.length; g++) {
        const ready = await ahead; signal?.throwIfAborted(); ahead = g + 1 < groups.length ? check(groups[g + 1]) : null; ahead?.catch(() => {});
        const go = []; for (const [i, why] of ready) if (why) { r.kept.push({ id: i.id, name: i.name, reason: why }); delete i.sure; done++; } else go.push(i);
        if (!go.length) { tell('', true); continue; }
        const got = new Map(), last = new Map(go.map(i => [i.parts.at(-1), i])); let lost = null;
        const on = (p, s) => { got.set(p, s); const i = last.get(p); if (i) { done++; tell(i.name); } };
        try { await (adapter.deleteBatch ? adapter.deleteBatch(go.flatMap(i => i.parts), on) : one(go.flatMap(i => i.parts), on)); } catch (e) { lost = e; }
        db.tx(() => { for (const i of go) if (!lost || i.parts.some(p => got.has(p))) settle(i, got); });
        if (lost) throw lost;
      }
    } catch (e) { r.status = signal?.aborted ? 'stopped' : 'interrupted'; r.error = signal?.aborted ? null : e.message; }
    r.ms = Date.now() - t0;
    if (r.deleted) db.run('INSERT INTO cleanups(profile_id,device,at,files,bytes) VALUES(?,?,?,?,?)', who, label || device, now(), r.deleted, r.bytes);
    tell('', true);
    if (r.deleted) await this.save(device, this.scanned.get(device)?.at || now(), this.scanned.get(device)?.failedFolders);
    return r;
  }
}
module.exports = { PhoneEngine };
