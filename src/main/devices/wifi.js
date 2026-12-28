// A phone running the Photo Vault app, on the same Wi-Fi. The laptop always calls the phone, never the other
// way round, so Windows Firewall has nothing to block. See phone-app/ for the other half.
const https = require('node:https');
const tls = require('node:tls');
const net = require('node:net');
const os = require('node:os');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const { fmt } = require('../engine/dates');

const PORT = 47800, PLACES = 6, LETTERS = /^[A-HJKMNP-Z2-9]{8}$/;
const wait = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });
const split = host => { const [h, p] = String(host).split(':'); return { host: h, port: Number(p) || PORT }; };

// One phone at one address. After pairing, `fp` is the only certificate accepted, checked before anything is sent.
class Link {
  constructor(address, { fp = null, token = null } = {}) {
    Object.assign(this, split(address), { fp, token, seen: null, busy: 0, queue: [] });
    this.agent = new https.Agent({ keepAlive: true, maxSockets: PLACES, maxFreeSockets: PLACES, keepAliveMsecs: 5000 });
    this.agent.createConnection = (_o, done) => {
      const s = tls.connect({ host: this.host, port: this.port, rejectUnauthorized: false, minVersion: 'TLSv1.2' });
      const slow = setTimeout(() => s.destroy(new Error('ETIMEDOUT')), 6000);
      s.once('secureConnect', () => {
        clearTimeout(slow); const fp = s.getPeerCertificate().fingerprint256?.replace(/:/g, '').toLowerCase();
        if (!fp || (this.fp && fp !== this.fp)) { s.destroy(); return done(new Error('NOT_THIS_PHONE')); }
        this.seen = fp; s.off('error', done); s.setNoDelay(true); done(null, s);
      });
      s.once('error', done); s.once('close', () => clearTimeout(slow));
    };
  }
  // Resolves with the response once it has started; anything but success becomes an error carrying the phone's reason.
  // The agent counts a connection only once its handshake is over, so a burst would open one for each request and
  // the phone would turn most of them away. The places are therefore counted here.
  async open(path, o = {}) {
    if (this.busy < PLACES) this.busy++; else await new Promise(r => this.queue.push(r));
    const leave = () => setImmediate(() => { const next = this.queue.shift(); if (next) next(); else this.busy--; });
    try { o.signal?.throwIfAborted(); const r = await this.request(path, o); if (r.destroyed) leave(); else r.once('close', leave); return r; } catch (e) { leave(); throw e; }
  }
  request(path, { method = 'GET', body, signal, quiet = 20000 } = {}) {
    return new Promise((resolve, reject) => {
      const headers = { host: 'phone' }; if (this.token) headers.authorization = `Bearer ${this.token}`; if (body != null) headers['content-length'] = Buffer.byteLength(body);
      const q = https.request({ agent: this.agent, method, path, headers, signal }, async r => {
        if (r.statusCode < 300) return resolve(r);
        try { const m = JSON.parse(await text(r)); reject(Object.assign(new Error(m.error), { status: r.statusCode })); } catch { reject(new Error(`The phone answered ${r.statusCode}`)); }
      });
      q.setTimeout(quiet, () => q.destroy(new Error('ETIMEDOUT'))); q.on('error', reject); q.end(body);
    });
  }
  async json(path, o) { return JSON.parse(await text(await this.open(path, o))); }
  close() { this.agent.destroy(); }
}
async function text(r) { let s = ''; r.setEncoding('utf8'); for await (const c of r) { s += c; if (s.length > 4e6) throw new Error('Too much data'); } return s; }
async function* lines(r) { let rest = ''; r.setEncoding('utf8'); for await (const c of r) { const p = (rest + c).split('\n'); rest = p.pop(); for (const l of p) if (l) yield JSON.parse(l); } if (rest) yield JSON.parse(rest); }

// ---- finding and pairing ----
async function hello(address, ms = 4000) {
  const l = new Link(address); try { const m = await l.json('/hello', { quiet: ms, signal: AbortSignal.timeout(ms) }); return m.app === 'photo-vault' ? { address, id: String(m.id), pairing: !!m.pairing, scanned: !!m.scanned, name: m.name || null } : null; } catch { return null; } finally { l.close(); }
}
const knock = (host, port, ms) => new Promise(r => { const s = net.connect({ host, port }); const end = ok => { s.destroy(); r(ok); }; s.setTimeout(ms, () => end(false)); s.once('connect', () => end(true)); s.once('error', () => end(false)); });
// Private networks this laptop is on, as "192.168.1." prefixes.
function networks() {
  const out = new Set();
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal && !/vEthernet|VirtualBox|VMware|WSL/i.test(name) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) out.add(a.address.replace(/\d+$/, ''));
  return [...out];
}
// Asks every address on the home network, on Photo Vault's own port only.
async function find({ only } = {}) {
  const hosts = only || networks().flatMap(n => Array.from({ length: 254 }, (_, i) => n + (i + 1))), found = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(64, hosts.length) }, async () => { while (i < hosts.length) { const h = hosts[i++], a = split(h); if (await knock(a.host, a.port, 900)) { const m = await hello(h); if (m) found.push(m); } } }));
  return found;
}
const stretch = (code, nonce) => new Promise((ok, no) => crypto.pbkdf2(code, `photo-vault-pair|${nonce}`, 200000, 32, 'sha256', (e, k) => e ? no(e) : ok(k)));
const mac = (key, s) => crypto.createHmac('sha256', key).update(s).digest('hex');
const cleanCode = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
async function pair(address, typed, laptop = os.hostname()) {
  const code = cleanCode(typed); if (!LETTERS.test(code)) throw new Error('WRONG_CODE');
  const l = new Link(address);
  try {
    await l.json('/hello'); l.fp = l.seen; // from here on, only this certificate
    const nonce = crypto.randomBytes(24).toString('hex'), key = await stretch(code, nonce);
    const m = await l.json('/pair', { method: 'POST', body: new URLSearchParams({ nonce, name: laptop, proof: mac(key, `laptop|${l.fp}`) }).toString() });
    const want = Buffer.from(mac(key, `phone|${l.fp}|${m.token}`)), got = Buffer.from(String(m.proof));
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) throw new Error('NOT_THIS_PHONE');
    return { id: String(m.id), name: String(m.name).slice(0, 60), address, fp: l.fp, token: m.token };
  } catch (e) { throw /^(WRONG_CODE|NO_CODE|NOT_THIS_PHONE)$/.test(e.message) ? e : new Error('NO_WIFI_PHONE'); } finally { l.close(); }
}

const asFile = m => ({ path: m.path.replace(/\//g, '\\'), name: m.name, size: m.size, mtime: fmt(new Date(m.modified * 1000)), modified: m.modified, uid: m.uid });
const FINAL = new Set(['UNPAIRED', 'NOT_THIS_PHONE', 'NO_SPACE']);
class WifiAdapter {
  constructor(phone) { this.link = new Link(phone.address, phone); this.samePaths = true; }
  close() { this.link.close(); }
  // Wi-Fi drops for a moment all the time. Try again for about half a minute before calling the phone gone.
  async steady(signal, fn) {
    for (let n = 0; ; n++) {
      try { return await fn(); } catch (e) {
        if (signal?.aborted || e.status || FINAL.has(e.message) || e.code === 'ENOSPC') throw e;
        if (n >= 6) throw new Error('DEVICE_GONE'); await wait(Math.min(8000, 500 * 2 ** n), signal);
      }
    }
  }
  async ready() { return this.link.json('/ready', { quiet: 4000 }); }
  async scan({ onItems, onProgress, signal }) {
    const list = await this.steady(signal, async () => { const all = []; let end = null; for await (const m of lines(await this.link.open('/scan', { signal, quiet: 60000 }))) { if (m.done != null) end = m.done; else all.push(m); } if (end !== all.length) throw new Error('The list was cut off'); return all; });
    // Camera first, newest first: what people look for.
    const camera = m => /^DCIM\//i.test(m.path) ? 0 : 1; list.sort((a, b) => camera(a) - camera(b) || b.modified - a.modified); let count = 0;
    for (let i = 0; i < list.length; i += 500) {
      signal?.throwIfAborted(); const part = list.slice(i, i + 500); count += part.length;
      onItems(part.map(asFile));
      onProgress({ count, folder: part.at(-1).path.split('/').at(-2) || '' }); await new Promise(r => setImmediate(r));
    }
    return { failedFolders: 0 };
  }
  // Only what is new since the phone's `mark`, or null when the phone wants everything to be listed.
  async recent(mark, { signal } = {}) {
    try { const all = []; let end = null; for await (const m of lines(await this.link.open(`/recent?${new URLSearchParams({ mark })}`, { signal }))) { if (m.done != null) end = m.done; else all.push(m); } if (end !== all.length) return null; return all.map(asFile); }
    catch (e) { if (signal?.aborted || e.message === 'UNPAIRED') throw e; return null; }
  }
  at(what, p, more = '') { return `/${what}?${new URLSearchParams({ id: p.uid, size: p.size, modified: p.modified, name: p.name })}${more}`; }
  reason(e) { throw e.message === 'MISSING' ? new Error('No longer on the phone') : e.message === 'CHANGED' ? new Error('Changed on the phone. Scan again to copy it.') : e; }
  async pull(p, dest, { signal, onBytes } = {}) {
    const h = crypto.createHash('sha256'), f = await fsp.open(dest, 'wx'); let size = 0;
    try {
      // After a dropout the transfer goes on from the last byte received; the phone refuses if the file changed meanwhile.
      while (size < p.size || !size) {
        const before = size;
        await this.steady(signal, async () => { const r = await this.link.open(this.at('file', p, `&from=${size}`), { signal }); for await (const c of r) { h.update(c); await f.write(c, 0, c.length, size); size += c.length; onBytes?.(size); } });
        if (size === before) break;
      }
      await f.sync(); return { size, sha256: h.digest('hex') };
    } catch (e) { return this.reason(e); } finally { await f.close(); }
  }
  // What the phone itself reads from its storage, without sending the file.
  async hash(p, { signal } = {}) { try { return (await this.steady(signal, () => this.link.json(this.at('hash', p), { signal, quiet: 600000 }))).sha256; } catch (e) { return this.reason(e); } }
  async thumb(p, dest) { const r = await this.link.open(`/thumb?id=${encodeURIComponent(p.uid)}`), b = []; let n = 0; for await (const c of r) { n += c.length; if (n > 4e6) throw new Error('Not a thumbnail'); b.push(c); } if (!b.length) throw new Error('No thumbnail'); await fsp.writeFile(dest, Buffer.concat(b)); }
  // The phone shows its own confirmation, then answers for each file. Never repeated by itself: asking twice would confuse.
  async deleteMany(list, { signal, onWaiting } = {}) {
    try {
      for await (const m of lines(await this.link.open('/delete', { method: 'POST', body: list.map(p => `${p.uid} ${p.size} ${p.modified}`).join('\n'), signal, quiet: 30000 }))) { if (m.waiting) onWaiting?.(); else if (m.results) return new Map(Object.entries(m.results)); }
    } catch (e) { if (signal?.aborted || e.status) throw e; }
    throw new Error('DEVICE_GONE');
  }
}
// Keeps one question open at a paired phone, which answers when something changes there. Tells whether the phone is reachable.
class Line {
  constructor({ target, onState, onLost, onGone, onAddress, look, pace = 8000 }) { Object.assign(this, { target, onState, onLost, onGone, onAddress, look, pace }); this.stopped = false; this.misses = 0; this.run(); }
  async run() {
    let n = -1;
    while (!this.stopped) {
      try {
        const t = this.target(); if (!this.link || this.link.address !== t.address) { this.link?.close(); this.link = new Link(t.address, t); this.link.address = t.address; n = -1; }
        let m; try { m = await this.link.json(`/watch?seen=${n}&wait=${n < 0 ? 0 : 50}`, { quiet: n < 0 ? 6000 : 65000 }); } catch (e) { if (e.status !== 404) throw e; m = { ...(await this.link.json('/ready', { quiet: 6000 })), old: true }; }
        if (this.stopped) break; this.misses = 0; const first = n < 0; n = m.n ?? -1; this.onState(m, first); if (m.old) await this.rest(this.pace);
      } catch (e) {
        if (this.stopped) break; this.link?.close(); this.link = null; n = -1;
        if (e.message === 'UNPAIRED') { this.stop(); this.onGone(); break; }
        if (++this.misses === 2) this.onLost(); // one dropped answer is not yet an absence
        if (this.misses >= 2) { const a = await this.look(this.misses).catch(() => null); if (a && a !== this.target().address) { this.onAddress(a); continue; } }
        await this.rest(Math.min(60000, this.misses < 3 ? 1500 : this.pace * Math.min(6, this.misses / 5 + 1)));
      }
    }
  }
  rest(ms) { return new Promise(r => { const t = setTimeout(r, ms); this.wake = () => { clearTimeout(t); r(); }; }); }
  // Try again now, for example after the laptop woke up.
  nudge() { this.misses = Math.min(this.misses, 2); this.wake?.(); }
  tell(status) { return this.link ? this.link.json('/status', { method: 'POST', body: new URLSearchParams(status).toString(), quiet: 6000 }) : Promise.reject(new Error('DEVICE_GONE')); }
  // The receipt: these photos were read back from this laptop's disk and match. `all` replaces what the phone knew.
  async got(list, all) { if (!this.link) throw new Error('DEVICE_GONE'); for (let i = 0; i === 0 || i < list.length; i += 8000) await this.link.json(`/got?all=${all && !i ? 1 : 0}`, { method: 'POST', body: list.slice(i, i + 8000).join('\n'), quiet: 15000 }); }
  post(path, body = '') { return this.link ? this.link.json(path, { method: 'POST', body, quiet: 20000 }) : Promise.reject(new Error('DEVICE_GONE')); }
  stop() { this.stopped = true; this.wake?.(); this.link?.close(); }
}
const prefixOf = address => address.split(':')[0].replace(/\d+$/, '');
module.exports = { Line, knock, prefixOf, split, WifiAdapter, Link, find, hello, pair, networks, PORT };
