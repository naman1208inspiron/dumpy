// The Create page: the photo dump editor in strewn/web, shown inside this app with the library as its photo source.
// The editor's files are shared with its own app and never changed here. It talks to a phone bridge; src/create/host.js
// is that bridge on a laptop, and the /phone/ addresses below answer it. Finished files go to Pictures\Dumpy.
const fs = require('node:fs'), fsp = fs.promises, path = require('node:path'), sharp = require('sharp');
const WEB = path.join(__dirname, '..', '..', 'strewn', 'web'), HOST = path.join(__dirname, '..', 'create');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', ttf: 'font/ttf', woff2: 'font/woff2', txt: 'text/plain', webmanifest: 'application/json' };
// What reads differently on a laptop. A test checks that every one of these is still in the editor.
const WORDS = [
  ["'Save to gallery'", "'Save to this laptop'"], ['to your gallery. Pick them in order in Instagram.', 'in Pictures, Dumpy'], ['Saved to your gallery, in the Dumpy album', 'Saved in Pictures, Dumpy'],
  ['this phone cannot add music', 'this laptop cannot add music'],
  ['Pinch and twist to resize and turn. Double tap to zoom inside the frame.', 'Scroll to resize, Shift and scroll to turn. Double click to zoom inside the frame.'], ["'Drag to move. Pinch and twist to resize and turn.'", "'Drag to move. Scroll to resize, Shift and scroll to turn.'"], ["'Drag to move. Pinch to resize.'", "'Drag to move. Scroll to resize.'"], ['Tap a style to add words', 'Click a style to add words'], ["'Tap to add'", "'Click to add'"],
];
const PATCH = require('../create/patch');
const brand = s => s.replace(/\bStrewn(?=\b|_)/g, 'Dumpy');
function page(name) {
  let s = brand(fs.readFileSync(path.join(WEB, name), 'utf8'));
  if (name === 'index.html') return s.replace('<link rel="stylesheet" href="app.css">', '<link rel="stylesheet" href="app.css"><link rel="stylesheet" href="host.css">').replace('<script type="module"', '<script src="host.js"></script><script src="choice.js"></script><script type="module"');
  if (name === 'js/app.js') for (const [a, b] of [...WORDS, ...PATCH]) s = s.replace(a, () => b);
  return s;
}
const send = (body, type, headers) => new Response(body, { headers: { 'content-type': type, 'cache-control': 'no-store', ...headers } }), no = (status, text) => new Response(text || null, { status });

/** still(file, size): a picture out of a video. room(): free memory in MB. lib(): the open library. folder(): where finished files go. serve(file, req): a file with ranges. show(files): offers to share them. awake(on): Windows. */
function studio({ lib, folder, serve, show, awake, still = async () => null, room = () => 9999 }) {
  let who = null, count = 0; const parts = new Map(), saved = new Map(), tmp = () => path.join(lib().vault, 'create');
  const row = id => { const r = /^[pv]\d+$/.test(id || '') && lib().row(Number(id.slice(1))); if (!r) throw new Error('Unknown photo'); return r; };
  const list = (from, to) => { const iso = t => { const d = new Date(t - new Date(t).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 19); };
    return lib().db.all(`SELECT m.id,m.taken_at,m.kind,m.width,m.height,m.name,m.favorite,m.profile_id,(SELECT p.path FROM phone_items p WHERE p.media_id=m.id LIMIT 1) path FROM media m WHERE m.trashed_at IS NULL AND m.live_of IS NULL AND m.hidden=0 AND m.thumb=1 AND m.date_source NOT IN ('guess','year') AND m.taken_at>=? AND m.taken_at<? ORDER BY m.taken_at DESC`, iso(from), iso(to))
      .filter(r => (!who || who.has(r.profile_id)) && !/Pictures[\\/](Dumpy|Strewn)[\\/]/i.test(r.path || '')).map(r => [(r.kind === 'video' ? 'v' : 'p') + r.id, new Date(r.taken_at).getTime(), r.width || 0, r.height || 0, (r.path || 'DCIM/').replaceAll('\\', '/'), r.name, r.favorite]); };
  const picture = async (r, s) => {
    let f = lib().abs(r.rel_path); if (r.kind === 'video') f = await still(lib().abs(r.rel_path), s) || lib().thumbPath(r.id); else if (/\.hei[cf]$/i.test(r.name)) { f = lib().previewPath(r.id); if (!fs.existsSync(f)) await lib().heicToJpeg(lib().abs(r.rel_path), f); }
    const make = x => sharp(x, { failOn: 'none' }).rotate().resize(s, s, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer(); return make(f).catch(() => make(lib().thumbPath(r.id)));
  };
  const part = q => { const p = parts.get(q.get('file')); if (!p) throw new Error('Unknown file'); return p; }, drop = async q => { const p = parts.get(q.get('file')); parts.delete(q.get('file')); if (p) await fsp.rm(p.file, { force: true }); };
  const jobs = {
    async begin(q) { const name = q.get('name') || '', type = q.get('type'); if (!/^[\w-]{1,80}\.(jpg|mp4)$/.test(name) || type !== (name.endsWith('mp4') ? 'video/mp4' : 'image/jpeg')) throw new Error('That file cannot be saved here'); await fsp.mkdir(tmp(), { recursive: true }); const id = String(++count), file = path.join(tmp(), id + '.part'); await fsp.writeFile(file, ''); parts.set(id, { name, file }); return id; },
    async add(q, req) { await fsp.appendFile(part(q).file, Buffer.from(await req.text(), 'base64')); return ''; },
    async finish(q) { const p = part(q), dir = folder(); await fsp.mkdir(dir, { recursive: true }); let to = path.join(dir, p.name); for (let i = 2; fs.existsSync(to); i++) to = path.join(dir, p.name.replace(/(\.\w+)$/, ` (${i})$1`)); await fsp.copyFile(p.file, to); await drop(q); const id = 's' + q.get('file'); saved.set(id, to); return id; },
    async drop(q) { await drop(q); return ''; }, async awake(q) { awake(q.get('on') === '1'); return ''; },
    async share(_q, req) { const l = JSON.parse(await req.text()).map(i => saved.get(i)).filter(Boolean); if (l.length) show(l); return ''; },
  };
  return async (req, u) => {
    const p = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html', q = u.searchParams;
    if (!p.startsWith('phone/')) {
      if (p === 'index.html') { const w = (q.get('who') || '').split(',').map(Number).filter(Boolean); who = w.length ? new Set(w) : null; }
      const root = p === 'host.js' || p === 'host.css' || p === 'choice.js' ? HOST : WEB, f = path.resolve(root, p), type = TYPES[path.extname(p).slice(1)]; if (!f.startsWith(root + path.sep) || !type || p === 'sw.js' || !fs.existsSync(f)) return no(404);
      return send(root === WEB && /^text\/(html|java)/.test(type) ? page(p) : await fsp.readFile(f), type);
    }
    const what = p.slice(6);
    if (req.method === 'POST') { if (!Object.hasOwn(jobs, what)) return no(404); try { return send(await jobs[what](q, req), 'text/plain'); } catch (e) { return no(500, e.code === 'ENOSPC' ? 'This laptop is full, so nothing was saved' : 'That could not be saved. Try again.'); } }
    if (what === 'room') return send(String(room()), 'text/plain');
    if (what === 'list') return send(JSON.stringify(list(Number(q.get('from')), Number(q.get('to')))), 'application/json');
    const r = row(q.get('id')), s = Math.max(64, Math.min(2048, Number(q.get('s')) || 1080));
    if (what === 'thumb') return serve(lib().thumbPath(r.id), req, true); if (what === 'photo') return send(await picture(r, s), 'image/jpeg'); if (what === 'video') return serve(lib().abs(r.rel_path), req); return no(404);
  };
}
module.exports = { studio, page, brand, WORDS, PATCH, WEB };
