// A folder, memory card or drive used as if it were a phone. Also powers the tests and the sample phone.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { kindOf } = require('../engine/metadata');
const { fmt } = require('../engine/dates');

class FolderAdapter {
  // skip(path, name): folders to leave out, such as Windows itself or the library.
  constructor(root, { remove, skip = () => false } = {}) { this.root = path.resolve(root); this.remove = remove; this.skip = skip; this.sums = new Map(); }
  full(p) { const f = path.resolve(this.root, p); if (!f.startsWith(this.root + path.sep) && !this.root.endsWith(path.sep)) throw new Error('Bad path'); return f; }
  async check() { if (!fs.existsSync(this.root)) throw new Error('DEVICE_GONE'); }
  async scan({ onItems, onProgress, signal }) {
    await this.check(); let count = 0, failedFolders = 0; const stack = [this.root];
    while (stack.length) {
      signal?.throwIfAborted(); const dir = stack.pop(); let list;
      try { list = await fsp.readdir(dir, { withFileTypes: true }); } catch { failedFolders++; continue; }
      const items = [];
      for (const e of list) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) { if (!/^(\.|\$)|^System Volume Information$/.test(e.name) && !this.skip(f, e.name)) stack.push(f); continue; }
        if (!e.isFile() || !kindOf(e.name)) continue;
        const st = await fsp.stat(f).catch(() => null); if (st) items.push({ path: path.relative(this.root, f), name: e.name, size: st.size, mtime: fmt(st.mtime) });
      }
      count += items.length; onItems(items); onProgress({ count, folder: path.basename(dir) });
    }
    return { failedFolders };
  }
  async pull(p, dest, { signal, onBytes }) {
    await this.check(); const h = crypto.createHash('sha256'); let size = 0;
    await pipeline(fs.createReadStream(this.full(p.path)), new Transform({ transform(c, _, cb) { h.update(c); size += c.length; onBytes?.(size); cb(null, c); } }), fs.createWriteStream(dest, { flags: 'wx', flush: true }), { signal });
    return { size, sha256: h.digest('hex') };
  }
  // What a file contains, so that one already in the library is not copied again. Kept while the file stays as it was.
  known(p) { return this.sums.get(`${p.path}|${p.size}|${p.mtime}`) || null; }
  async hash(p, { signal, onBytes } = {}) {
    const had = this.known(p); if (had) return had; await this.check(); const f = this.full(p.path), h = crypto.createHash('sha256'), ok = async () => { const s = await fsp.stat(f); if (s.size !== p.size || fmt(s.mtime) !== p.mtime) throw new Error('It changed while it was being read'); };
    await ok(); for await (const c of fs.createReadStream(f, { highWaterMark: 1 << 20, signal })) { h.update(c); onBytes?.(c.length); } await ok();
    const d = h.digest('hex'); this.sums.set(`${p.path}|${p.size}|${p.mtime}`, d); return d;
  }
  async delete(p) {
    await this.check(); const f = this.full(p.path), st = await fsp.stat(f).catch(() => null);
    if (!st) return 'missing'; if (st.size !== p.size || fmt(st.mtime) !== p.mtime) return 'changed';
    if (!this.remove) return 'refused';
    await this.remove(f); return fs.existsSync(f) ? 'refused' : 'deleted';
  }
  async thumbSource(p) { return this.full(p.path); }
}
module.exports = { FolderAdapter };
