// The Windows Recycle Bin of a drive: is there one, how much still fits, and did a file really arrive in it.
// Windows throws out the oldest things in a full bin without asking, so nothing may be sent there that does not fit.
const fs = require('node:fs'), fsp = require('node:fs/promises'), path = require('node:path'), { execFile } = require('node:child_process');
const run = (exe, args) => new Promise(r => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', exe), args, { windowsHide: true, timeout: 8000 }, (e, out) => r(e ? '' : String(out))));
const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\', value = (t, n) => { const m = new RegExp(`${n}\\s+REG_DWORD\\s+0x([0-9a-f]+)`, 'i').exec(t); return m ? parseInt(m[1], 16) : null; };
let sid = null;

/** What one $I file says: where the thing was and how large it is. */
function readEntry(b) {
  if (b.length < 28) return null; const v = b.readBigInt64LE(0), size = Number(b.readBigInt64LE(8));
  const raw = v === 2n ? b.subarray(28, 28 + b.readUInt32LE(24) * 2) : b.subarray(24, 24 + 520); return { size, from: raw.toString('utf16le').split('\0')[0] };
}
class Bin {
  constructor(dir, cap) { this.dir = dir; this.cap = cap; this.seen = new Map(); this.used = 0; }
  async look() {
    const names = new Set((await fsp.readdir(this.dir)).filter(n => /^\$I/i.test(n)));
    for (const [n, e] of this.seen) if (!names.has(n)) { this.used -= e.size; this.seen.delete(n); }
    for (const n of names) if (!this.seen.has(n)) { const e = await fsp.readFile(path.join(this.dir, n)).then(readEntry).catch(() => null); if (e) { this.seen.set(n, e); this.used += e.size; } }
    return this;
  }
  room() { return Math.max(0, this.cap - this.used); }
  /** True when this file, and all of it, lies in the bin. */
  async has(file, size) {
    const old = new Set(this.seen.keys()); await this.look();
    for (const [n, e] of this.seen) if (!old.has(n) && e.from.toLowerCase() === file.toLowerCase()) { const s = await fsp.stat(path.join(this.dir, n.replace(/^\$I/i, '$R'))).catch(() => null); if (s?.size === size) return true; }
    return false;
  }
}
/** The bin for files under `folder`, or { why } when files from there cannot be kept in one. */
async function binOf(folder) {
  const root = path.parse(path.resolve(folder)).root; if (process.platform !== 'win32' || !/^[a-z]:\\$/i.test(root)) return { why: 'nobin' };
  sid ||= /S-1-[\d-]+/.exec(await run('whoami.exe', ['/user', '/fo', 'csv', '/nh']))?.[0]; if (!sid) return { why: 'nobin' };
  const dir = path.join(root, '$Recycle.Bin', sid); if (!fs.existsSync(dir)) return { why: 'nobin' };
  const [vol, off] = await Promise.all([run('mountvol.exe', [root, '/L']), run('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer', '/v', 'NoRecycleFiles'])]);
  if (value(off, 'NoRecycleFiles')) return { why: 'binoff' };
  const id = /\{[0-9a-f-]+\}/i.exec(vol)?.[0], set = id ? await run('reg.exe', ['query', KEY + id]) : ''; if (value(set, 'NukeOnDelete')) return { why: 'binoff' };
  // Without a setting of its own Windows takes about a twentieth of the drive.
  const d = await fsp.statfs(root), mb = value(set, 'MaxCapacity'), cap = mb != null ? mb * 1048576 : Number(d.blocks) * Number(d.bsize) * .04;
  return new Bin(dir, cap).look();
}
/** Folders that a cloud service mirrors: deleting there deletes on every other device too. */
function cloudOf(folder, env = process.env) {
  const p = path.resolve(folder).toLowerCase(), under = r => r && (p + '\\').startsWith(path.resolve(r).toLowerCase() + '\\'); if ([env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].some(under)) return 'OneDrive';
  for (const s of p.split(/[\\/]/)) { const m = /^(onedrive|dropbox|google drive|googledrive|my drive|icloud ?drive|icloud ?photos|mega|pcloud ?drive|box sync|nextcloud)\b/.exec(s); if (m) return { onedrive: 'OneDrive', dropbox: 'Dropbox', mega: 'MEGA', nextcloud: 'Nextcloud' }[m[1]] || (/google|my drive/.test(m[1]) ? 'Google Drive' : /icloud/.test(m[1]) ? 'iCloud' : 'a cloud service'); }
  return null;
}
module.exports = { binOf, cloudOf, readEntry, Bin };
