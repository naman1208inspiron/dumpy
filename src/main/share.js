// Sharing from the laptop: the files go straight to the programs already installed here, signed in as they are.
// This app has no account anywhere and uploads nothing; the person still picks the chat and presses send there.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), fsp = fs.promises;

/** exe: Share.exe. lib(): the open library. made(): the folder with finished posts. open(url), show(file): Windows. temp: an own folder. dry: only say what would happen. */
function sharing({ exe, lib, made, open, show, temp, dry }) {
  const run = (what, files) => new Promise((ok, no) => {
    const p = spawn(exe, dry ? [what, 'dry'] : [what], { windowsHide: false, stdio: ['pipe', 'pipe', 'pipe'] }); let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; }); p.on('error', no); p.stdin.on('error', () => {});
    p.on('close', c => c === 0 ? ok(out.trim()) : no(Object.assign(new Error(`share ${what} ${c} ${err.trim()}`), { code: c }))); p.stdin.end((files || []).join('\n') + '\n', 'utf8');
  });
  // A photo in Apple's format becomes a JPEG on the way out, because most chats cannot show it. Everything else goes as it is.
  const outgoing = async r => {
    const f = lib().abs(r.rel_path); if (!/\.hei[cf]$/i.test(r.name)) return f; const dir = path.join(temp, String(r.id)), to = path.join(dir, r.name.replace(/\.\w+$/, '.jpg')); if (fs.existsSync(to)) return to;
    try { let p = lib().previewPath(r.id); if (!fs.existsSync(p)) await lib().heicToJpeg(f, p); await fsp.mkdir(dir, { recursive: true }); await fsp.copyFile(p, to); return to; } catch { return f; }
  };
  /** what: { ids } from the library, or { made } with names of finished files. */
  async function files(what) {
    let l; if (Array.isArray(what?.made)) l = what.made.map(n => { if (path.basename(String(n)) !== n) throw new Error('Bad request'); return path.join(made(), n); });
    else { const ids = (what?.ids || []).map(Number).filter(Number.isInteger).slice(0, 1000), rows = ids.map(i => lib().info(i)).filter(Boolean); l = []; for (const r of rows) l.push(await outgoing(r)); }
    const here = l.filter(f => fs.existsSync(f)); if (!here.length) throw new Error(l.length > 1 ? 'These files are no longer in the library folder.' : 'This file is no longer in the library folder.'); return here;
  }
  let known = null; const apps = () => known ||= run('apps').then(t => ({ telegram: /telegram/.test(t), whatsapp: /whatsapp/.test(t) }), () => { known = null; return { telegram: false, whatsapp: false }; });
  /** Answers with what is left to do: 'open' when the program asks for the chat itself, 'paste' when the files wait on the clipboard. */
  async function send(what, how) {
    const l = await files(what), has = await apps(); if (how === 'show') { if (!dry) show(l[0]); return { next: 'open', n: l.length }; }
    if (how === 'telegram' && has.telegram) { try { const did = await run('telegram', l); return { next: 'open', n: l.length, did }; } catch { /* the clipboard does it too */ } }
    if (how === 'more') { const p = run('sheet', l); await Promise.race([p, new Promise(r => setTimeout(r, 1500))]); p.catch(() => {}); return { next: 'open', n: l.length }; }
    const did = await run('clip', l); if (how === 'copy') return { next: 'paste', n: l.length, did };
    const url = how === 'whatsapp' ? has.whatsapp ? 'whatsapp://' : 'https://web.whatsapp.com/' : has.telegram ? 'tg://' : 'https://web.telegram.org/'; if (!dry) await open(url); return { next: 'paste', n: l.length, did, url, web: url.startsWith('https') };
  }
  const clear = () => fsp.rm(temp, { recursive: true, force: true }).catch(() => {});
  return { files, apps, send, clear };
}
module.exports = { sharing };
