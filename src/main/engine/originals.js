// After an import: moves the originals to the Recycle Bin, one by one, each only after it was read from the
// first byte to the last and found the same as its copy. A copy that was read back in the last two weeks and has not
// been touched since is not read again (see Library.healthy). Whatever is in doubt stays where it is.
const fs = require('node:fs'), fsp = require('node:fs/promises'), path = require('node:path');
const { hashFile, markOf, now } = require('./library'), { fmt } = require('./dates');

const inside = (f, root) => (path.resolve(f) + path.sep).toLowerCase().startsWith((path.resolve(root) + path.sep).toLowerCase().replace(/[\\/]+$/, path.sep));
/** Every file of the last look through the folder that Dumpy has a copy of, and how many it has none of. */
function ready(phone, key) {
  const all = [...phone.current(key).values()]; phone.refresh(key, all); const have = all.filter(i => i.state === 'safe');
  return { items: have, bytes: have.reduce((n, i) => n + i.size, 0), others: all.length - have.length };
}
const WHY = { changed: 'It changed since the import', gone: 'It is no longer in the folder', copy: 'The copy in Dumpy is missing or damaged', differ: 'It is not the same as the copy in Dumpy', same: 'It is the very file Dumpy uses', busy: 'Another program is using it', full: 'The Recycle Bin is full', half: 'Its other half could not be checked' };

/**
 * trash(file): moves one file to the Recycle Bin. bin: { look(), room(), has(file, size) }.
 * Stops at once when a file left the folder but did not arrive in the bin.
 */
async function removeOriginals({ lib, phone, key, root, trash, bin, signal, emit = () => {} }) {
  const { items } = ready(phone, key), db = lib.db, who = lib.who(key), scan = phone.current(key), r = { removed: [], bytes: 0, kept: [], status: 'done' };
  // Small files first, so that as many as possible fit in the bin.
  items.sort((a, b) => a.size - b.size); const total = items.reduce((n, i) => n + i.size, 0); let done = 0, read = 0, told = 0;
  const tell = (name, force) => { if (!force && Date.now() - told < 120) return; told = Date.now(); emit('originals', { done, total: items.length, bytes: read, all: total, name }); };
  const keep = (i, why) => r.kept.push({ name: i.name, path: i.parts[0].path, reason: WHY[why] || why, why });
  const same = async p => {
    const src = path.resolve(root, p.path); if (!inside(src, root) || inside(src, lib.root)) return { why: 'same' };
    const l = phone.link(key, p); if (!l?.media_id || l.trashed_at) return { why: 'copy' }; const mine = lib.abs(l.rel_path);
    const [a, b] = await Promise.all([src, mine].map(f => fsp.lstat(f, { bigint: true }).catch(() => null)));
    if (!a) return { why: 'gone' }; if (!b) return { why: 'copy' }; if (!a.isFile()) return { why: 'changed' };
    if (a.dev === b.dev && a.ino === b.ino) return { why: 'same' };
    if (Number(a.size) !== p.size || fmt(new Date(Number(a.mtimeMs))) !== p.mtime) return { why: 'changed' };
    const mark = await markOf(src);
    const mineOk = await lib.healthy({ id: l.media_id, rel_path: l.rel_path, hash: l.hash }, { onBytes: () => signal?.throwIfAborted() }).catch(() => false); signal?.throwIfAborted(); if (!mineOk) return { why: 'copy' };
    const srcOk = await hashFile(src, n => { signal?.throwIfAborted(); read += n; tell(p.name); }).catch(e => { signal?.throwIfAborted(); return e; }); if (srcOk instanceof Error) return { why: 'busy' }; if (srcOk !== l.hash) return { why: 'differ' };
    return { src, mark, id: l.media_id, p };
  };
  // While one file moves to the bin the next few are already being read. A large file is read on its own.
  const checks = new Map(), check = async i => { const sure = []; for (const p of i.parts) { const s = await same(p); if (s.why) return { why: s.why }; sure.push(s); } return { sure }; };
  const begin = n => { if (n < items.length && !checks.has(n) && items[n].size <= bin.room()) { const c = check(items[n]); c.catch(() => {}); checks.set(n, c); } return checks.get(n); };
  try {
    tell('', true); await bin.look();
    for (const [n, i] of items.entries()) {
      signal?.throwIfAborted(); done = n; tell(i.name);
      if (i.size > bin.room()) { keep(i, 'full'); r.full = true; continue; }
      const mine = begin(n); for (let k = n + 1; k < n + 4 && items[k]?.size < 64e6; k++) begin(k);
      const c = await mine, sure = c.sure || []; let why = c.why || null; checks.delete(n);
      if (why) { keep(i, why); continue; }
      for (const s of sure) {
        signal?.throwIfAborted(); if (await markOf(s.src) !== s.mark) { why = 'changed'; break; }
        try { await trash(s.src); } catch { why = 'busy'; break; } if (fs.existsSync(s.src)) { why = 'busy'; break; }
        db.tx(() => { db.run('UPDATE phone_items SET deleted_at=? WHERE profile_id=? AND device=? AND path=?', now(), who, key, s.p.path); db.run('UPDATE media SET phone_deleted_at=? WHERE id=?', now(), s.id); });
        r.removed.push({ id: s.id, name: s.p.name, from: s.src }); r.bytes += s.p.size;
        if (!await bin.has(s.src, s.p.size)) { r.status = 'nobin'; return r; }
      }
      if (why) keep(i, why); else scan.delete(i.id); done = n + 1; tell(i.name);
    }
  } catch (e) { r.status = signal?.aborted ? 'stopped' : 'interrupted'; if (!signal?.aborted) r.error = e.message; } finally {
    await Promise.allSettled(checks.values());
    if (r.removed.length) db.run('INSERT INTO cleanups(profile_id,device,at,files,bytes) VALUES(?,?,?,?,?)', who, key, now(), r.removed.length, r.bytes);
    tell('', true);
  }
  return r;
}
module.exports = { removeOriginals, ready };
