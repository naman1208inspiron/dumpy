// Drives helper/PhoneBridge.exe, which speaks to Android and iPhone over the cable.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const readline = require('node:readline');

class Bridge {
  constructor(exe, { args = [], quietMs = 15000 } = {}) { this.exe = exe; this.args = args; this.quietMs = quietMs; this.jobs = new Map(); this.n = 0; }
  start() {
    if (this.proc) return;
    const proc = this.proc = spawn(this.exe, this.args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const fail = () => { if (this.proc === proc) this.proc = null; for (const [k, j] of this.jobs) if (j.proc === proc) { this.jobs.delete(k); j.reject(new Error('The phone connection stopped')); } };
    proc.on('error', fail); proc.on('exit', fail); proc.stdin.on('error', () => {});
    readline.createInterface({ input: proc.stdout }).on('line', line => {
      let m; try { m = JSON.parse(line); } catch { return; }
      const j = this.jobs.get(m.id); if (!j) return; j.seen = Date.now();
      if (m.ev === 'done') { this.jobs.delete(m.id); j.resolve(m); }
      else if (m.ev === 'error') { this.jobs.delete(m.id); j.reject(new Error(m.message)); }
      else j.on?.(m);
    });
  }
  call(cmd, args = {}, { on, signal } = {}) {
    signal?.throwIfAborted(); this.start(); const id = ++this.n, proc = this.proc;
    return new Promise((resolve, reject) => {
      const abort = () => this.stop(proc); // the only way to stop a transfer midway; the partial file is discarded
      let watch; const end = f => v => { clearInterval(watch); signal?.removeEventListener('abort', abort); f(v); };
      signal?.addEventListener('abort', abort, { once: true });
      this.jobs.set(id, { resolve: end(resolve), reject: end(reject), on, proc, seen: Date.now() });
      if (args.device) watch = setInterval(() => this.checkAlive(id, args.device), this.quietMs / 3);
      proc.stdin.write(JSON.stringify({ id, cmd, ...args }) + '\n');
    });
  }
  // Windows can hang forever on a phone whose cable was pulled. After a quiet spell, ask a second helper whether it is still there.
  async checkAlive(id, device) {
    const j = this.jobs.get(id); if (!j || j.probing || Date.now() - j.seen < this.quietMs) return;
    j.probing = true; const probe = new Bridge(this.exe, { args: this.args });
    const timer = setTimeout(() => probe.stop(), this.quietMs);
    const list = await probe.devices().catch(() => null); clearTimeout(timer); probe.stop(); j.probing = false; j.seen = Date.now();
    if (list && !list.some(d => d.id === device) && this.jobs.delete(id)) { this.stop(j.proc); j.reject(new Error('DEVICE_GONE')); }
  }
  devices() { return this.call('devices').then(m => m.devices); }
  // Forget the process at once, so the next call starts a new one instead of talking to a dying one.
  stop(proc = this.proc) { if (this.proc === proc) this.proc = null; proc?.kill(); }
}

class WpdAdapter {
  constructor(bridge, device) { this.bridge = bridge; this.device = device; }
  async present(e) {
    // Tell a pulled cable apart from one unreadable file.
    if (e.message === 'DEVICE_GONE') throw e;
    const list = await this.bridge.devices().catch(() => []);
    throw list.some(d => d.id === this.device) ? e : new Error('DEVICE_GONE');
  }
  scan({ onItems, onProgress, signal }) {
    return this.bridge.call('scan', { device: this.device }, { signal, on: m => m.ev === 'items' ? onItems(m.items) : onProgress({ count: m.count, folder: m.folder }) });
  }
  async pull(p, dest, { signal, onBytes }) {
    try { return await this.bridge.call('pull', { device: this.device, path: p.path, size: p.size, uid: p.uid, dest }, { signal, on: m => onBytes?.(m.bytes) }); }
    catch (e) { if (signal?.aborted) throw e; return this.present(e); }
  }
  async delete(p) {
    try { return (await this.bridge.call('delete', { device: this.device, path: p.path, size: p.size, uid: p.uid })).status; } catch (e) { return this.present(e); }
  }
  // Many files over one open connection. Each answer is reported as it comes, so nothing already deleted is forgotten if
  // the cable is pulled. Never stopped halfway: the caller sends small groups and stops between them.
  async deleteBatch(parts, on) {
    try { await this.bridge.call('deleteMany', { device: this.device, files: parts.map(p => ({ path: p.path, size: p.size, uid: p.uid, mtime: p.mtime })) }, { on: m => { if (m.ev === 'gone') on(parts[m.n], m.status); } }); }
    catch (e) { return this.present(e); }
  }
  async thumb(p, dest) {
    await this.bridge.call('thumb', { device: this.device, path: p.path, size: p.size, uid: p.uid, dest });
    if (!fs.statSync(dest).size) throw new Error('No thumbnail');
  }
}
module.exports = { Bridge, WpdAdapter };
