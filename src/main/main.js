const { app, BrowserWindow, ipcMain, protocol, dialog, shell, nativeImage, powerSaveBlocker, nativeTheme, session, Notification, safeStorage, powerMonitor, Tray, Menu, webFrameMain } = require('electron');
const fs = require('node:fs'), crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const sharp = require('sharp');
const { Library } = require('./engine/library');
const { PhoneEngine } = require('./engine/phone');
const { ext, isHeic } = require('./engine/metadata');
const { spawn } = require('node:child_process');
const { SnapAdapter, partsOf } = require('./devices/snap'), { FolderAdapter } = require('./devices/folder'), { removeOriginals, ready } = require('./engine/originals'), { binOf, cloudOf } = require('./bin');
const { Bridge, WpdAdapter } = require('./devices/wpd');
const wifi = require('./devices/wifi');
const { Auto } = require('./auto');
const NAME = require('../name.json').name; // what people see; folders, ids and settings keep their old names so nothing gets lost
const { clean: cleanPlan, whatOf, wider, WHAT } = require('./engine/schedule');

if (process.env.PHOTO_VAULT_HOME) app.setPath('userData', path.resolve(process.env.PHOTO_VAULT_HOME));
const { giveYear } = require('./year'); const { studio } = require('./create'), { give } = require('./give');
// When graphics memory runs out, Windows ends the graphics part of the app and it starts again. Without this switch the whole app closes after a few times.
app.commandLine.appendSwitch('disable-gpu-process-crash-limit'); app.disableDomainBlockingFor3DAPIs(); // and the globe may come back at once
protocol.registerSchemesAsPrivileged([{ scheme: 'vault', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);

const configFile = () => path.join(app.getPath('userData'), 'config.json');
const SAMPLE = process.env.PHOTO_VAULT_SAMPLE;
let config = {}, win, lib, phone, job = null, scanJob = null, folders = [], phones = [], polling = null;
// Separate helpers, so a scan, a copy, a thumbnail and a preview never wait in the same line or stop each other.
const helperExe = app.isPackaged ? path.join(process.resourcesPath, 'helper', 'PhoneBridge.exe') : path.join(__dirname, '..', '..', 'helper', 'bin', 'PhoneBridge.exe');
const { sharing } = require('./share');
const bridge = new Bridge(helperExe), pipe = new Bridge(helperExe), peek = new Bridge(helperExe), look = new Bridge(helperExe);
const emit = (type, data) => { if (win && !win.isDestroyed()) win.webContents.send('event', { type, data }); };
const saveConfig = () => { fs.mkdirSync(path.dirname(configFile()), { recursive: true }); fs.writeFileSync(configFile(), JSON.stringify(config, null, 2)); };

// ---- automatic backup ----
const auto = new Auto({ lib: () => lib, phones: () => deviceList().filter(d => !d.folder || d.sample), busy: () => !!job || !!scanJob, run: backupPhone, paused: () => (config.pausedUntil || 0) > Date.now(), ...(process.env.PHOTO_VAULT_SETTLE && { settle: Number(process.env.PHOTO_VAULT_SETTLE), gap: 0 }),
  changed: (key, r) => { emit('phones', rows()); for (const w of wifiPhones()) if (!key || key === 'wifi:' + w.id) tellPhone(w.id); if (r) afterBackup(key, r); } });
let soonTimer = null; const soon = () => { soonTimer ||= setTimeout(() => { soonTimer = null; emit('phones', rows()); runAsks().then(() => auto.tick()).then(() => { clearTimeout(waker); const ms = auto.rest(); if (ms != null && ms < 36e5) waker = setTimeout(soon, ms + 50); }).catch(e => console.error(e)); }, 400); };
let waker = null;
// One whole backup of one phone. The first one copies while it is still scanning; later ones look first and usually copy little.
async function backupPhone(key) {
  if (!lib || !fs.existsSync(lib.vault)) throw new Error('The library folder is not available.'); // never start a new, empty one by itself
  const r = await (async () => {
  const quick = await justNew(key); if (quick) return quick;
  const first = !lib.phone(key)?.last_ok, scan = startScan(key), opts = s => ({ label: adapterFor(key).d.name, signal: s }); scan.catch(() => {});
  let r = { status: 'done', copied: 0, duplicates: 0, failed: [], bytes: 0 };
  if (first) { for (let i = 0; i < 50 && !phone.live.has(key); i++) await new Promise(ok => setTimeout(ok, 20)); r = await runJob('import', s => phone.import(key, adapterFor(key).a, [], { ...opts(s), stream: true }), key); if (r.status !== 'done') { await stopScan(); return r; } }
  const seen = await scan; r.failedFolders = seen.failedFolders;
  const fresh = phone.fresh(key); if (!fresh.length || r.failed.length) return { ...r, left: fresh.length };
  const more = await runJob('import', s => phone.import(key, adapterFor(key).a, fresh, opts(s)), key), left = phone.fresh(key).length;
  return { ...more, copied: more.copied + r.copied, bytes: more.bytes + r.bytes, failedFolders: seen.failedFolders, left };
  })();
  return r;
}
// Live: the phone names what is new since the last backup, and only that is copied. Everything is still compared once a day.
async function justNew(key) {
  const row = lib.phone(key), d = deviceList().find(x => x.key === key); if (!d?.live || !row?.last_ok || !row.mark || !(await phone.remembered(key))) return null;
  if (!(Date.now() - Date.parse(phone.scanned.get(key)?.at) < 864e5) || phone.scanned.get(key)?.failedFolders) return null;
  const { a } = adapterFor(key), files = await a.recent(row.mark); if (!files) return null; const fresh = await phone.merge(key, files); if (!fresh.length && !phone.fresh(key).length) return { status: 'done', copied: 0, duplicates: 0, failed: [], bytes: 0, left: 0 };
  const r = await runJob('import', s => phone.import(key, a, phone.fresh(key), { label: d.name, signal: s }), key); return { ...r, live: true, left: phone.fresh(key).length };
}
// Receipts: the phone marks a photo as received only after its copy here was read back and matched. While a backup
// runs they go out as they happen; in between, the phone's count is compared with ours and anything missing is sent.
const receipts = new Map(); let receiptTimer = null; const sending = new Map();
function receipt(key, p) { if (!key.startsWith('wifi:') || !p.uid || p.modified == null) return; if (!sending.has(key)) sending.set(key, []); sending.get(key).push(`${p.uid} ${p.modified}`); receiptTimer ||= setTimeout(flushReceipts, 500); }
async function flushReceipts() {
  receiptTimer = null; for (const [key, list] of [...sending]) { sending.delete(key); const line = lines.get(key.slice(5)); if (!line || !online.get(key.slice(5))?.live) continue; try { await line.got(list, false); const s = receipts.get(key); if (s) for (const x of list) s.add(x); } catch { receipts.delete(key); } }
}
async function sendReceipts(key, count) {
  const id = key.slice(5), line = lines.get(id); if (!line || !lib || job || !online.get(id)?.live) return; if (!phone.scans.has(key) && !(await phone.remembered(key))) return;
  const items = [...phone.scans.get(key).values()]; phone.refresh(key, items); const want = new Set(items.filter(i => i.state === 'safe').flatMap(i => i.parts).filter(p => p.uid && p.modified != null).map(p => `${p.uid} ${p.modified}`)), had = receipts.get(key);
  if (had && (count == null || count === had.size) && had.size === want.size && [...want].every(x => had.has(x))) return;
  await line.got([...want], true).then(() => receipts.set(key, want), () => receipts.delete(key));
}
// The phone's year in review and its Create page also know this year's photos that have left it for this laptop.
const yearly = new Map();
async function sendYear(id, have, now) {
  const line = lines.get(id), key = 'wifi:' + id, y = yearly.get(id) || {}; if (!line || !lib || job || y.on || (!now && Date.now() - (y.at || 0) < 9e4)) return; yearly.set(id, { on: true });
  try {
    if (!phone.scans.has(key)) await phone.remembered(key).catch(() => {}); const here = new Set([...phone.scans.get(key)?.values() || []].map(i => i.mediaId).filter(Boolean));
    await giveYear({ line, lib, who: lib.who(key), here, have, still: shellStill, stop: () => !!job || !lines.has(id) });
  } catch { /* the phone went away; it is asked again when it is back */ } finally { yearly.set(id, { at: Date.now() }); }
}
function afterBackup(key, r) {
  if (key.startsWith('wifi:')) { sendReceipts(key); const m = online.get(key.slice(5)); if (typeof m?.year === 'string') sendYear(key.slice(5), m.year, true); }
  const p = lib?.phone(key); emit('backedUp', { key, ...r, failed: r.failed || [] }); if (!p) return;
  if (r.status === 'done' && r.copied && !p.plan?.told) { tellDone('Backup finished', `${r.copied.toLocaleString()} files from ${p.name || 'your phone'} are now on this laptop.`); if (p.plan) lib.savePhone(key, { plan: { ...p.plan, told: true } }); }
}
// A phone that has not been backed up for a week deserves one quiet reminder a week, not more.
function remind() {
  for (const p of auto.list()) { const row = lib.phone(p.key); if (!p.plan || p.plan.mode === 'off' || !p.last) continue; const late = p.plan.mode === 'weekly' ? 15 : 7; if (Date.now() - p.last < late * 864e5 || Date.now() - (row.warned || 0) < 7 * 864e5) continue;
    lib.savePhone(p.key, { warned: Date.now() }); tellDone(`${p.name || 'A phone'} has not been backed up lately`, `Open ${NAME} to see how to fix it.`); }
}
// What a phone's own screen shows about its backup. Only totals; the laptop chooses and checks the files itself.
const sums = new Map();
function spare(key) {
  const items = phone?.scans.get(key); if (!items) return null; const st = lib.phone(key)?.last_ok, had = sums.get(key); if (had && had.st === st && had.n === items.size) return had.v;
  const all = [...items.values()]; phone.refresh(key, all); const ok = all.filter(i => i.state === 'safe'), out = { safe: ok.length };
  for (const c of ['all', 'older30', 'older90', 'older180', 'older365', 'last1', 'last2', 'last3', 'last6', 'bigger50', 'bigger100', 'bigger500']) { const l = ok.filter(chosen(c)); out['free.' + c] = `${l.length}:${l.reduce((n, i) => n + i.size, 0)}`; }
  sums.set(key, { st, n: items.size, v: out }); return out;
}
function chosen(c) {
  const [, kind, n] = /^(all|older|last|bigger)(\d*)$/.exec(c) || [], day = t => { const p = x => String(x).padStart(2, '0'), d = new Date(t); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  if (kind === 'all') return () => true; if (kind === 'bigger') return i => i.size > n * 1e6;
  if (kind === 'older') { const cut = day(Date.now() - n * 864e5); return i => i.at < cut; } if (kind === 'last') { const d = new Date(), want = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - n); d.setDate(Math.min(want, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); const cut = day(d); return i => i.at >= cut; }
  return () => false;
}
async function tellPhone(id, extra = {}) {
  const line = lines.get(id), key = 'wifi:' + id; if (!line || !lib || !online.has(id)) return; const p = auto.list().find(x => x.key === key); if (!p) return;
  if (!phone.scans.has(key) && p.last) await phone.remembered(key).catch(() => {}); const plan = p.plan || {}, me = lib.people().find(x => x.id === p.person), who = lib.people().length;
  const s = { last: p.last || '', next: p.next || '', error: p.error || '', running: p.running || job?.key === key ? 1 : '', hold: p.hold || '', owner: me?.name || '', share: me?.shared == null ? '' : Number(me.shared), household: who > 1 ? 1 : '', 'plan.mode': plan.mode || '', 'plan.hours': plan.hours || '', 'plan.time': plan.time || '', 'plan.day': plan.day ?? '', 'plan.charging': plan.charging ? 1 : '', 'plan.what': p.what, 'plan.at': lib.phone(key)?.plan?.at || '', freed: p.freed ?? '', ...spare(key), ...extra };
  await line.tell(s).catch(() => {});
}
// Wishes sent from a phone's own screen: back up now, change the schedule, free up space. A phone can only ask about itself.
let asks = [];
function answerPhone(w, wishes) {
  const key = 'wifi:' + w.id;
  for (const [k, v] of Object.entries(wishes)) {
    if (asks.some(a => a.key === key && a.k === k && a.v === v)) continue;
    // Settings are the same on both sides and the latest change wins, so hearing one twice does no harm.
    if (k === 'plan') { const [mode, hours, time, day, charging, what, at] = String(v).split(','), had = lib.phone(key)?.plan; if (!at || Number(at) > (had?.at || 0)) setPlan(key, { mode, hours: Number(hours), time, day: Number(day), charging: charging === '1', what: what || whatOf(had) }, Number(at)); tellPhone(w.id, { 'done.plan': v }); continue; }
    if (k === 'share') { lib.share(lib.who(key), v === '1'); tellPhone(w.id, { 'done.share': v }); emit('changed'); continue; }
    // A wish counts once. The answer can get lost with the Wi-Fi, and an old "free up space" must never run a second time.
    const sign = [w.id, k, v.length > 80 ? v.slice(0, 40) + crypto.createHash('sha1').update(v).digest('hex') : v].join('|'); if ((config.heard || []).includes(sign)) { tellPhone(w.id, { ['done.' + k]: v }); continue; }
    config.heard = [...(config.heard || []), sign].slice(-60); saveConfig();
    if (k === 'clean' && (job || scanJob || asks.length)) tellPhone(w.id, { 'done.clean': v, 'freed.error': 'BUSY', 'freed.at': Date.now() }); // never saved for later
    else if (k === 'backup' || k === 'clean') asks.push({ key, id: w.id, k, v }); else tellPhone(w.id, { ['done.' + k]: v });
  }
}
let asking = false;
async function runAsks() {
  if (asking) return; asking = true;
  try {
    while (asks.length && lib && !job && !scanJob) {
      const a = asks[0]; await tellPhone(a.id, { ['done.' + a.k]: a.v }); asks.shift();
      if (a.k === 'backup') { auto.force(a.key); await new Promise(r => setTimeout(r, 50)); continue; }
      // "older30@<time>@p12,v7": the group, and exactly the photos that were on the phone's screen when the person agreed.
      const [what, , ids] = String(a.v).split('@'), named = ids == null ? null : new Set(ids.split(',')); let out;
      try { await startScan(a.key); const list = [...phone.scans.get(a.key).values()]; phone.refresh(a.key, list); const go = list.filter(i => i.state === 'safe').filter(chosen(what)).filter(i => !named || i.parts.some(p => named.has(p.uid))).map(i => i.id); out = await runJob('clean', s => phone.clean(a.key, adapterFor(a.key).a, go, { label: adapterFor(a.key).d.name, signal: s }), a.key); }
      catch (e) { out = { deleted: 0, bytes: 0, kept: [], error: e.message }; }
      sums.delete(a.key); await tellPhone(a.id, { freed: out.bytes, 'freed.files': out.deleted, 'freed.kept': out.kept.length, 'freed.error': out.error || '', 'freed.at': Date.now() }); emit('changed');
    }
  } finally { asking = false; }
}
// `at` orders changes made here and on the phone. It never goes back, even when one of the two clocks is slow.
function setPlan(key, plan, at) {
  const old = lib.phone(key)?.plan; if (!plan) { lib.savePhone(key, { plan: null }); soon(); return rows(); }
  const next = cleanPlan(plan), was = cleanPlan(old), what = WHAT.includes(plan.what) ? plan.what : whatOf(old), same = old && ['mode', 'time', 'day', 'hours'].every(k => next[k] === was[k]);
  lib.savePhone(key, { plan: { ...next, since: same ? was.since : Date.now(), at: at || Math.max(Date.now(), (old?.at || 0) + 1), what, told: old?.told, skip: old?.skip }, ...(old && wider(whatOf(old), what) && lookAgain(key)) });
  if (key.startsWith('wifi:')) tellPhone(key.slice(5)); soon(); return rows();
}
// More is wanted than before, so the next backup goes through the whole phone and not only what is new.
const lookAgain = key => key.startsWith('wifi:') ? { mark: null } : { last_ok: null };
// The rows the screens show, with how much each connected phone could free.
const rows = () => auto.list().map(p => { const s = p.ready && !p.running ? spare(p.key) : null, [n, b] = (s?.['free.all'] || '0:0').split(':').map(Number); return { ...p, safe: n, free: b }; });

// ---- staying around when the window is closed ----
let tray = null, quitting = false;
const REAL = !SAMPLE && !process.env.PHOTO_VAULT_HOME; // tests and the sample must never touch what starts with Windows
const stays = () => config.prefs?.background === 'on';
function applyBackground() {
  if (REAL && app.isPackaged && config.prefs?.background) app.setLoginItemSettings({ openAtLogin: stays(), args: ['--hidden'] });
  if (stays() && !tray) {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', '..', 'build', 'icon.png')).resize({ width: 32, height: 32 })); tray.setToolTip(`${NAME}`);
    tray.on('click', openWindow); tray.setContextMenu(Menu.buildFromTemplate([{ label: `Open ${NAME}`, click: openWindow }, { label: 'Back up now', click: () => { for (const p of auto.list()) if (p.ready) auto.force(p.key); } }, { label: 'Pause until tomorrow', type: 'checkbox', checked: (config.pausedUntil || 0) > Date.now(), click: i => { const d = new Date(); d.setHours(24, 0, 0, 0); config.pausedUntil = i.checked ? d.getTime() : 0; saveConfig(); if (i.checked && auto.running) job?.c.abort(); soon(); } }, { type: 'separator' }, { label: 'Quit', click: () => { quitting = true; if (win) win.close(); if (!win || win.isDestroyed()) app.quit(); } }]));
  } else if (!stays() && tray) { tray.destroy(); tray = null; }
}
function openWindow() { if (!win) return createWindow(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); }

async function shellThumb(file) {
  const img = await nativeImage.createThumbnailFromPath(file, { width: 640, height: 480 });
  return img.isEmpty() ? null : img.toPNG();
}
// A large still out of a video, made by Windows, so the video never has to be opened inside the app. Two at a time.
// Windows can hang on a damaged video. After 12 seconds the small picture is used instead, and that video is not tried again.
const hung = new Set(), waitFor = (p, ms) => { let t; return Promise.race([p, new Promise(ok => { t = setTimeout(ok, ms, 'late'); })]).finally(() => clearTimeout(t)); };
let stills = 0; const stillLine = []; async function shellStill(file, size) {
  if (hung.has(file)) return null;
  if (stills >= 2) await new Promise(ok => stillLine.push(ok)); else stills++;
  try { for (const n of size > 1080 ? [1920, 1080] : [1080]) { const i = await waitFor(nativeImage.createThumbnailFromPath(path.normalize(file), { width: n, height: n }).catch(() => null), 12000); if (i === 'late') { hung.add(file); return null; } if (i && !i.isEmpty()) return i.toJPEG(95); } return null; } finally { const next = stillLine.shift(); if (next) next(); else stills--; }
}
async function openLibrary(root) {
  if (lib && path.resolve(root).toLowerCase() === path.resolve(lib.root).toLowerCase()) return;
  if (folders.some(f => overlaps(f.folder, root))) throw new Error('That folder is part of the source you are backing up. Pick a different one.');
  fs.mkdirSync(root, { recursive: true });
  // Open the new library before letting go of the old one, so a bad folder changes nothing.
  const next = new Library(root, { recycle: f => shell.trashItem(f), shellThumb, emit });
  const old = lib; lib = next; if (phone) phone.lib = lib; else { phone = new PhoneEngine(lib, report); phone.onSafe = receipt; } // a running scan carries on
  if (old) await old.close();
  config.root = root; saveConfig(); lib.resumeThumbs(); lib.purgeExpired(30).catch(() => {});
}
const inside = (x, y) => { const r = path.relative(path.resolve(y), path.resolve(x)); return !r || (!/^\.\.([\\/]|$)/.test(r) && !path.isAbsolute(r)); }; // x lies in y
const overlaps = (a, b) => inside(a, b) || inside(b, a);
// The folder being imported. It is not a phone: nothing in it is ever deleted, and it is not listed anywhere afterwards.
let incoming = null; const NOT_PHOTOS = /^(windows|program files( \(x86\))?|programdata|appdata|node_modules)$/i;
const snapKey = who => `folder:snapchat:${Number(who)}`;
function startImport(f) {
  incoming?.c.abort(); const key = 'folder:' + path.resolve(f).toLowerCase(), name = path.basename(f) || f, root = path.resolve(lib.root).toLowerCase();
  incoming = { key, name, folder: f, c: new AbortController(), known: !!lib.db.get('SELECT 1 x FROM phone_items WHERE device=? LIMIT 1', key), a: new FolderAdapter(f, { skip: (p, n) => NOT_PHOTOS.test(n) || p.toLowerCase() === root }) }; return { name, path: f, known: incoming.known };
}
function freeSpace(p) { for (let d = path.resolve(p); ; d = path.dirname(d)) { try { const s = fs.statfsSync(d); return Number(s.bavail) * Number(s.bsize); } catch { if (d === path.dirname(d)) return 0; } } }
function suggestRoot() {
  // Prefer the internal drive with the most room, not simply C:.
  let best = null;
  for (const l of 'CDEFGHIJ') try { const s = fs.statfsSync(`${l}:\\`), free = Number(s.bavail) * Number(s.bsize); if (!best || free > best.free) best = { l, free }; } catch { /* no such drive */ }
  // Libraries made under the old name are found again.
  const at = best && best.l !== 'C' ? `${best.l}:\\` : app.getPath('pictures'), old = path.join(at, 'Photo Vault Library');
  return { path: fs.existsSync(path.join(old, '.vault')) ? old : path.join(at, `${NAME} Library`), free: best?.free || 0 };
}

// ---- phones over Wi-Fi: { id, name, address, at, fp, token } in the config, the token locked to this Windows account ----
// `at` remembers the phone's address on each network it was seen on.
const online = new Map(), wifiLinks = new Map(), lines = new Map(); let swept = 0;
const wifiPhones = () => (config.wifi || []).filter(w => !SAMPLE || w.address.startsWith('127.0.0.1:')); // the sample talks to itself only
const wifiDevices = () => wifiPhones().filter(w => online.has(w.id)).map(w => { const s = online.get(w.id); return { key: 'wifi:' + w.id, id: w.id, name: w.name, os: 'android', wifi: true, ready: !s.problem, problem: s.problem || null, mark: s.old ? null : s.mark, charging: s.charging, old: !!s.old, live: !!s.live }; });
function wifiAdapter(w) {
  let a = wifiLinks.get(w.id);
  if (!a) wifiLinks.set(w.id, a = new wifi.WifiAdapter({ address: w.address, fp: w.fp, token: safeStorage.decryptString(Buffer.from(w.token, 'base64')) }));
  return a;
}
const dropLink = id => { wifiLinks.get(id)?.close(); wifiLinks.delete(id); };
const wifiSearch = () => wifi.find(SAMPLE ? { only: /^127\.0\.0\.1:\d+$/.test(process.env.PHOTO_VAULT_WIFI || '') ? [process.env.PHOTO_VAULT_WIFI] : [] } : {});
function watchPhones() {
  for (const w of wifiPhones()) if (!lines.has(w.id) && !w.unpaired) lines.set(w.id, new wifi.Line({
    target: () => ({ address: w.address, fp: w.fp, token: safeStorage.decryptString(Buffer.from(w.token, 'base64')) }),
    onState: (m, first) => {
      const was = JSON.stringify(wifiDevices()); m.live = Number.isInteger(m.got); online.set(w.id, m); const net = wifi.prefixOf(w.address);
      if ((m.name && m.name !== w.name) || w.at?.[net] !== w.address) { w.name = m.name || w.name; w.at = { ...w.at, [net]: w.address }; saveConfig(); }
      if (JSON.stringify(wifiDevices()) !== was) emit('devices', deviceList());
      if (lib) lib.savePhone('wifi:' + w.id, { name: w.name, os: 'android', seen: Date.now() });
      if (first) tellPhone(w.id); if (m.live && !auto.running) sendReceipts('wifi:' + w.id, m.got).catch(() => {}); if (typeof m.year === 'string' && !auto.running) sendYear(w.id, m.year); if (m.asks) answerPhone(w, m.asks); soon();
    },
    onLost: () => { online.delete(w.id); dropLink(w.id); emit('devices', deviceList()); soon(); },
    onGone: () => { online.delete(w.id); dropLink(w.id); lines.delete(w.id); w.unpaired = true; saveConfig(); emit('devices', deviceList()); },
    onAddress: a => { w.address = a; saveConfig(); dropLink(w.id); },
    look: misses => findAgain(w, misses),
  }));
}
// Looks for a phone that stopped answering: first where it was on this network before, now and then on the whole network.
// A network this phone was never seen on is searched only when the person asks.
async function findAgain(w, misses, asked) {
  if (SAMPLE) return null; const nets = wifi.networks();
  for (const n of nets) { const a = w.at?.[n]; if (a && a !== w.address) { const s = wifi.split(a); if (await wifi.knock(s.host, s.port, 1500)) { const h = await wifi.hello(a); if (h?.id === w.id) return a; } } }
  const known = nets.some(n => w.at?.[n] || w.address.startsWith(n)), gap = misses < 8 ? 120000 : 1800000;
  if (!asked && (!known || Date.now() - swept < gap)) return null; swept = Date.now(); return (await wifi.find()).find(f => f.id === w.id)?.address || null;
}
async function wifiPair(address, code) {
  let a = String(address || '').trim();
  if (a) { if (!/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(a) || (SAMPLE && !a.startsWith('127.0.0.1:'))) throw new Error('NO_WIFI_PHONE'); }
  else { const l = (await wifiSearch()).filter(f => f.pairing); if (!l.length) throw new Error('NO_WIFI_PHONE'); if (l.length > 1) throw new Error('MANY_PHONES'); a = l[0].address; }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows could not protect the connection key, so the phone was not connected.');
  const p = await wifi.pair(a, code); dropLink(p.id);
  config.wifi = [...(config.wifi || []).filter(w => w.id !== p.id), { ...p, at: { [wifi.prefixOf(p.address)]: p.address }, token: safeStorage.encryptString(p.token).toString('base64') }]; saveConfig(); lines.get(p.id)?.stop(); lines.delete(p.id); watchPhones();
  for (let i = 0; i < 40 && !online.has(p.id); i++) await new Promise(r => setTimeout(r, 150)); emit('devices', deviceList()); return 'wifi:' + p.id;
}
async function wifiForget(id) {
  if (scanJob?.key === 'wifi:' + id || job?.key === 'wifi:' + id) throw new Error('BUSY'); const w = (config.wifi || []).find(x => x.id === id); if (!w) return;
  await wifiAdapter(w).link.json('/unpair', { method: 'POST', quiet: 3000 }).catch(() => {}); lines.get(id)?.stop(); lines.delete(id); dropLink(id); online.delete(id); config.wifi = config.wifi.filter(x => x.id !== id); saveConfig(); emit('devices', deviceList());
}

const deviceList = () => [...phones, ...wifiDevices(), ...folders];
function adapterFor(key, via = pipe) {
  const d = deviceList().find(x => x.key === key); if (d?.wifi) return { d, a: wifiAdapter(wifiPhones().find(w => w.id === d.id)) };
  if (!d || (SAMPLE && !d.folder)) throw new Error('DEVICE_GONE');
  return { d, a: d.folder ? new FolderAdapter(d.folder, { remove: f => d.sample ? fsp.rm(f) : shell.trashItem(f) }) : new WpdAdapter(via, d.id) };
}
async function pollPhones() {
  if (SAMPLE) return; // the sample must never see, let alone touch, a real phone
  if (job || scanJob || polling) return polling;
  return polling = bridge.devices().then(list => {
    const next = list.map(d => ({ ...d, key: d.serial || d.id }));
    if (JSON.stringify(next) !== JSON.stringify(phones)) { phones = next; if (lib) for (const d of next) if (d.ready) lib.savePhone(d.key, { name: d.name, os: d.os, seen: Date.now() }); emit('devices', deviceList()); soon(); }
  }).catch(() => {}).finally(() => { polling = null; });
}
// Reads the laptop copies ahead of time, so freeing space on the phone does not have to wait for it later. Any other
// work comes first, and on battery it waits.
let proving = null, proveTimer = null;
function checkAhead(ms = 15000) {
  clearTimeout(proveTimer); proveTimer = setTimeout(() => {
    if (!lib || proving) return; if (job || scanJob || powerMonitor.isOnBatteryPower()) return checkAhead(12e4);
    const c = proving = new AbortController(); lib.proveAhead(c.signal, { pause: 5 }).catch(() => {}).finally(() => { proving = null; });
  }, ms);
}
async function runJob(kind, fn, key = null) {
  if (job) throw new Error('BUSY'); proving?.abort();
  const c = new AbortController(); job = { kind, c, key }; const block = powerSaveBlocker.start('prevent-app-suspension');
  try { return await fn(c.signal); } finally { job = null; sums.clear(); soon(); checkAhead(); pipe.stop(); powerSaveBlocker.stop(block); if (win && !win.isDestroyed()) win.setProgressBar(-1); emit('changed'); }
}
// A scan belongs to the app, not to a screen: asking again while it runs just joins it.
async function startScan(key) {
  if (scanJob?.key === key) return scanJob.promise;
  if (job) throw new Error('BUSY');
  await stopScan(); const { a } = adapterFor(key, bridge), c = new AbortController(), block = powerSaveBlocker.start('prevent-app-suspension');
  const mine = scanJob = { key, c }; await polling;
  mine.promise = phone.scan(key, a, c.signal).catch(e => { throw c.signal.aborted ? new Error('STOPPED') : e; }).finally(() => { if (scanJob === mine) scanJob = null; soon(); powerSaveBlocker.stop(block); });
  return mine.promise;
}
async function stopScan() { const s = scanJob; if (!s) return; s.c.abort(); await s.promise?.catch(() => {}); if (scanJob === s) scanJob = null; }
// Progress also shows on the taskbar button, for when the window itself is minimised.
function report(type, data) {
  if (type === 'scan' && data.device === incoming?.key) return emit('importLook', data); // a phone may be scanned at the same time
  emit(type, data); if (!job || !win || win.isDestroyed()) return;
  if (type === 'import') win.setProgressBar(data.counting || !data.total ? 2 : data.bytes / data.total); else if (type === 'clean') win.setProgressBar(data.total ? data.done / data.total : 2);
}
function tellDone(title, body) { if (!process.env.PHOTO_VAULT_QUIET && !(win && !win.isDestroyed() && win.isFocused()) && Notification.isSupported()) { const n = new Notification({ title, body }); n.on('click', openWindow); n.show(); } }
// Fetches one file from the phone to look at it before deciding. Only the latest is kept, outside the library.
let looking = null;
async function preview(key, id) {
  cancelPreview(); const item = phone.find(key, String(id)); if (!item) throw new Error('Scan the phone first.');
  if (item.mediaId && lib.row(item.mediaId) && fs.existsSync(lib.abs(lib.row(item.mediaId).rel_path))) return { url: `vault://view/${item.mediaId}` };
  const { a, d } = adapterFor(key, look), p = item.parts[0], c = new AbortController(), mine = looking = { c, file: null, id };
  let src;
  if (d.folder) src = await a.thumbSource(p);
  else {
    const dir = path.join(lib.vault, 'look'); await fsp.rm(dir, { recursive: true, force: true }).catch(() => {}); await fsp.mkdir(dir, { recursive: true });
    if (freeSpace(dir) < p.size + 5e8) throw new Error('NO_SPACE');
    src = path.join(dir, `${Date.now()}${ext(p.name)}`);
    try { const got = await a.pull(p, src, { signal: c.signal, onBytes: b => emit('preview', { id, bytes: b, total: p.size }) }); if (got.size !== p.size) throw new Error('The file did not arrive completely. Try again.'); }
    finally { look.stop(); }
  }
  if (looking !== mine) throw new Error('STOPPED');
  mine.file = src;
  if (isHeic(p.name)) { mine.show = path.join(lib.vault, 'look', `${Date.now()}-heic.jpg`); await fsp.mkdir(path.dirname(mine.show), { recursive: true }); await lib.heicToJpeg(src, mine.show); }
  return { url: `vault://look/${encodeURIComponent(id)}?${Date.now()}` };
}
function cancelPreview() { looking?.c.abort(); looking = null; }
const ids = a => { if (!Array.isArray(a)) throw new Error('Bad request'); return a.map(Number).filter(Number.isInteger); };
const pick = async opts => { if (!app.isPackaged && process.env.PHOTO_VAULT_PICK) { const l = process.env.PHOTO_VAULT_PICK.split('|'); return opts.properties?.includes('multiSelections') ? l : l[0]; } const r = await dialog.showOpenDialog(win, opts); return r.canceled ? null : opts.properties?.includes('multiSelections') ? r.filePaths : r.filePaths[0]; };

const api = {
  state: () => ({ ready: !!lib, root: config.root || null, free: config.root ? freeSpace(config.root) : 0, suggest: suggestRoot(), prefs: config.prefs || {}, devices: deviceList(), phones: rows(), people: lib ? lib.people() : [], version: app.getVersion(), error: config.error }),
  prefs: p => { config.prefs = { ...config.prefs, ...p }; saveConfig(); applyTheme(); applyBackground(); return config.prefs; },
  pickFolder: title => pick({ title: String(title || 'Choose a folder'), properties: ['openDirectory', 'createDirectory'] }),
  // Lets the person choose where backups are saved. A folder that already holds other things gets its own subfolder.
  chooseLibrary: async () => {
    if (job) throw new Error('BUSY');
    let f = await pick({ title: 'Choose where to save the backup', properties: ['openDirectory', 'createDirectory'], defaultPath: config.root }); if (!f) return false;
    if (!fs.existsSync(path.join(f, '.vault')) && fs.readdirSync(f).length) f = path.join(f, fs.existsSync(path.join(f, 'Photo Vault Library', '.vault')) ? 'Photo Vault Library' : `${NAME} Library`);
    await openLibrary(f); emit('changed'); return true;
  },
  openLibrary: async root => { if (job) throw new Error('BUSY'); if (!path.isAbsolute(root)) throw new Error('Choose a full folder path.'); await openLibrary(root); return true; },
  wifiList: () => wifiPhones().map(w => ({ id: w.id, name: w.name, address: w.address.replace(/:47800$/, ''), online: online.has(w.id), unpaired: !!w.unpaired, problem: online.get(w.id)?.problem || null })),
  phones: rows, phoneFolders: key => phone.folders(String(key)), setSkip: (key, list) => { const old = lib.phone(String(key))?.plan; lib.savePhone(String(key), { plan: { ...old, ...cleanPlan(old), what: whatOf(old), skip: list.map(String) }, ...lookAgain(String(key)) }); soon(); },
  setPlan: (key, plan) => setPlan(String(key), plan), backupNow: async key => { if (job || scanJob) throw new Error('BUSY'); auto.force(String(key)); },
  people: () => lib.people(), savePerson: p => { const id = lib.person(p); emit('changed'); return id; }, share: (id, on) => { lib.share(id, on); emit('changed'); }, setOwner: (key, id) => { if (job || scanJob) throw new Error('BUSY'); lib.setOwner(String(key), id); emit('changed'); soon(); },
  lookFor: async id => { const w = wifiPhones().find(x => x.id === id); if (!w) return false; const a = await findAgain(w, 0, true); if (a) { w.address = a; saveConfig(); dropLink(id); } lines.get(id)?.nudge(); return !!a; },
  wifiFind: async () => (await wifiSearch()).map(f => ({ ...f, known: wifiPhones().some(w => w.id === f.id) })), wifiPair, wifiForget,
  phoneApp: () => shell.showItemInFolder(phoneFile()),
  giveApp: async on => { giving?.stop(); giving = null; if (!on) return null; const g = await give({ file: phoneFile(), name: NAME, news: m => emit('give', m) }); giving?.stop(); giving = g; return { url: g.url, code: g.code }; },
  room: () => room(),
  // How the Create page is doing: it runs as a program of its own, which Windows ends when memory runs out.
  studio: () => {
    const left = room(); let alive = null; if (editor) { alive = true; try { process.kill(editor, 0); } catch { alive = false; editor = 0; awake(false); } } return { left, alive };
  },
  devices: async () => { watchPhones(); await pollPhones(); return deviceList(); },
  addFolder: async () => {
    const f = await pick({ title: 'Choose a folder or memory card', properties: ['openDirectory'] }); if (!f) return null;
    if (overlaps(f, lib.root)) throw new Error('That folder overlaps your library. Pick a different one.');
    return addFolder(f, path.basename(f) || f);
  },
  // ---- photos from a folder on this laptop: choose, look, copy. The originals are only read. ----
  pickImport: async () => {
    const f = await pick({ title: 'Choose a folder with photos', properties: ['openDirectory'] }); if (!f) return null; if (inside(f, lib.root)) throw new Error('That folder is already part of your library. Pick a different one.');
    return startImport(f);
  },
  lookImport: async () => { const m = incoming; if (!m?.folder) throw new Error('Choose a folder first.'); const stop = e => { throw m.c.signal.aborted ? new Error('STOPPED') : e; }, s = await phone.scan(m.key, m.a, m.c.signal).catch(stop), same = await phone.owned(m.key, m.a, { signal: m.c.signal, onProgress: compare => emit('importLook', { compare }) }).catch(stop), fresh = s.items.filter(i => i.state === 'new'); return { photos: fresh.filter(i => i.kind === 'photo').length, videos: fresh.filter(i => i.kind === 'video').length, bytes: fresh.reduce((n, i) => n + i.size, 0), had: s.items.length - fresh.length, failedFolders: s.failedFolders, same, owner: lib.who(m.key), known: m.known, free: freeSpace(lib.root) }; },
  // ---- Snapchat's own export. Each person has their own, so a later export only adds what is new. The ZIPs are only read. ----
  pickSnap: async (who, unpacked) => {
    const got = await pick(unpacked ? { title: 'Choose the unpacked Snapchat folder', properties: ['openDirectory'] } : { title: 'Choose every ZIP file from Snapchat', properties: ['openFile', 'multiSelections'], filters: [{ name: 'ZIP files', extensions: ['zip'] }] }); if (!got) return null;
    if (unpacked && inside(got, lib.root)) throw new Error('That folder is already part of your library. Pick a different one.');
    const { files, missing } = unpacked ? { files: [], missing: [] } : partsOf(got), key = snapKey(who); if (lib.who(key) !== Number(who)) lib.setOwner(key, who);
    incoming?.c.abort(); incoming = { key, name: 'Snapchat', snap: true, who: Number(who), missing, c: new AbortController(), a: new SnapAdapter({ files, folder: unpacked ? got : undefined }) }; return { zips: files.length, names: unpacked ? [got] : files.map(f => path.basename(f)), missing };
  },
  lookSnap: async () => { const m = incoming; if (!m?.snap) throw new Error('Choose the files first.'); const s = await phone.scan(m.key, m.a, m.c.signal).catch(e => { throw m.c.signal.aborted ? new Error('STOPPED') : e; }), n = s.items.filter(i => i.state === 'new'); return { ...m.a.report, missing: m.missing, photos: n.filter(i => i.kind === 'photo').length, videos: n.filter(i => i.kind === 'video').length, bytes: n.reduce((t, i) => t + i.size, 0), had: s.items.length - n.length, free: freeSpace(lib.root) }; },
  importSnap: captions => { const m = incoming; if (!m?.snap) throw new Error('Choose the files first.'); if (job) throw new Error('BUSY'); lib.savePhone(m.key, { name: m.name, os: 'folder' }); m.a.captions = !!captions; m.a.drawn = m.a.undrawn = 0;
    return runJob('import', async s => { const r = await phone.import(m.key, m.a, phone.fresh(m.key), { label: m.name, signal: s, loose: true }), rep = m.a.report, open = phone.fresh(m.key).length; lib.setting(m.key, { at: Date.now(), last: rep.last, gone: rep.gone, open, bad: rep.bad.length + m.missing.length, videoCaptions: rep.videoCaptions, plain: captions ? m.a.undrawn : rep.photoCaptions });
      if (!s.aborted) tellDone(r.status === 'done' ? 'Import finished' : 'Import stopped', `${r.copied.toLocaleString()} snaps copied from Snapchat.`); return { ...r, folder: m.name, snap: true, owner: m.who, undrawn: m.a.undrawn, gone: rep.gone, videoCaptions: rep.videoCaptions, undated: lib.undatedIn(r.session) }; }, m.key); },
  // Before someone deletes in Snapchat: is every snap that was copied still here and whole?
  snapState: who => { const key = snapKey(who), s = lib.setting(key); return s ? { ...s, ...lib.db.get("SELECT COUNT(*) n, COALESCE(SUM(m.id IS NULL OR m.trashed_at IS NOT NULL),0) away FROM phone_items p LEFT JOIN media m ON m.id=p.media_id WHERE p.device=? AND p.profile_id=?", key, Number(who)) } : null; },
  checkSnaps: who => runJob('check', async s => { const key = snapKey(who), l = lib.db.all('SELECT m.* FROM phone_items p JOIN media m ON m.id=p.media_id WHERE p.device=? AND p.profile_id=? AND m.trashed_at IS NULL', key, Number(who)); let ok = 0, told = 0; const bad = [];
    for (const m of l) { if (s.aborted) break; if (await lib.healthy(m)) ok++; else { bad.push(m.name); lib.db.run('DELETE FROM phone_items WHERE device=? AND profile_id=? AND media_id=?', key, Number(who), m.id); /* so that the next look at the ZIPs copies it again */ } if (Date.now() - told > 150) { told = Date.now(); emit('snapCheck', { done: ok + bad.length, total: l.length }); } } return { ok, bad, total: l.length, stopped: s.aborted }; }),
  // ---- afterwards: the originals of the last folder, to the Recycle Bin ----
  originals: async () => {
    const m = incoming; if (!m?.folder) throw new Error('Choose the folder again.'); const r = ready(phone, m.key), cloud = cloudOf(fs.realpathSync(m.folder)), bin = await binOf(fs.realpathSync(m.folder));
    return { n: r.items.length, bytes: r.bytes, others: r.others, path: m.folder, name: m.name, library: lib.root, cloud, why: bin.why || null, room: bin.why ? 0 : bin.room() };
  },
  // Every folder that was imported once and still has files Dumpy holds a copy of.
  importedFolders: () => lib.phones().filter(p => p.os === 'folder' && !p.device.startsWith('folder:snapchat:')).map(p => ({ key: p.device, name: p.name, path: p.device.slice(7), n: lib.db.get('SELECT COUNT(*) n FROM phone_items p JOIN media m ON m.id=p.media_id WHERE p.device=? AND p.deleted_at IS NULL AND m.trashed_at IS NULL', p.device).n })).filter(f => f.n && fs.existsSync(f.path)).map(f => { const real = fs.realpathSync.native(f.path); return { ...f, path: real, name: f.name || path.basename(real) }; }),
  openImported: async key => {
    if (job) throw new Error('BUSY'); const p = lib.phone(String(key)), f = String(key).slice(7); if (p?.os !== 'folder' || !path.isAbsolute(f) || !fs.existsSync(f)) throw new Error('That folder is no longer there.');
    const real = fs.realpathSync.native(f), root = path.resolve(lib.root).toLowerCase(); incoming?.c.abort(); incoming = { key: String(key), name: p.name, folder: real, c: new AbortController(), known: true, a: new FolderAdapter(real, { skip: (x, n) => NOT_PHOTOS.test(n) || x.toLowerCase() === root }) };
    await phone.scan(incoming.key, incoming.a, incoming.c.signal); return true;
  },
  removeOriginals: () => {
    const m = incoming; if (!m?.folder) throw new Error('Choose the folder again.');
    return runJob('originals', async signal => { const root = fs.realpathSync(m.folder), bin = await binOf(root); if (cloudOf(root) || bin.why) throw new Error('Files from this folder cannot go to the Recycle Bin, so nothing was removed.'); return removeOriginals({ lib, phone, key: m.key, root, bin, signal, emit, trash: f => shell.trashItem(f) }); }, m.key);
  },
  openBin: () => { spawn('explorer.exe', ['shell:RecycleBinFolder'], { detached: true, stdio: 'ignore' }).unref(); },
  stopImport: () => { incoming?.c.abort(); incoming = null; },
  importFolder: who => { const m = incoming; if (!m?.folder) throw new Error('Choose a folder first.'); if (job) throw new Error('BUSY'); if (who && !m.known) lib.setOwner(m.key, who); lib.savePhone(m.key, { name: m.name, os: 'folder' });
    return runJob('import', async s => { const r = await phone.import(m.key, m.a, phone.fresh(m.key), { label: m.name, signal: s, loose: true }); if (!s.aborted) tellDone(r.status === 'done' ? 'Import finished' : 'Import stopped', `${r.copied.toLocaleString()} files copied from ${m.name}.`); return { ...r, folder: m.name, owner: lib.who(m.key), undated: lib.undatedIn(r.session) }; }, m.key); },
  setDate: (a, day) => { const was = lib.setDate(ids(a), day == null ? null : String(day)); emit('changed'); return was; }, undoDate: was => { lib.undoDate(was); emit('changed'); },
  scan: key => startScan(key), remembered: key => phone.remembered(key),
  preview, cancelPreview, openPreview: async () => { if (looking?.file) { const e = await shell.openPath(looking.file); if (e) throw new Error(e); } },
  chrome: dark => { chromeDark = !!dark; applyTheme(); },
  phoneStates: key => phone.states(key),
  import: async (key, list, opts) => { if (!opts?.stream) await stopScan(); return runJob('import', async s => { const { a, d } = adapterFor(key); const r = await phone.import(key, a, list.map(String), { label: d.name, signal: s, restore: !!opts?.restore, stream: !!opts?.stream }); if (d.os === 'ios' && r.failed.some(f => /bytes arrived/.test(f.reason))) r.tip = 'originals'; if (r.status === 'done') { const n = phone.scans.has(key) ? phone.fresh(key).length : null; if (n === 0 && !r.failed.length && !r.partialScan && !phone.scanned.get(key)?.failedFolders) lib.savePhone(key, { last_ok: Date.now(), error: null, waiting: 0, copied: r.copied, mark: d.mark ?? null, name: d.name, os: d.os }); else if (n) lib.savePhone(key, { waiting: n }); } if (!opts?.quiet && !s.aborted) tellDone(r.status === 'done' ? 'Backup finished' : 'Backup stopped', r.status === 'done' ? `${r.copied.toLocaleString()} files copied to this laptop.` : `Everything copied so far is saved. Open ${NAME} to continue.`); return r; }, key); },
  clean: async (key, list) => { await stopScan(); return runJob('clean', async s => { const { a, d } = adapterFor(key); const r = await phone.clean(key, a, list.map(String), { label: d.name, signal: s }); if (!s.aborted) tellDone('Phone clean-up finished', `${r.deleted.toLocaleString()} files deleted from the phone.`); sums.delete(key); return r; }, key); },
  stop: what => what === 'scan' ? stopScan() : job?.c.abort(),
  timeline: () => lib.timeline(), info: id => lib.info(id), trashList: () => lib.trash(), stats: () => lib.stats(),
  hide: (a, on) => lib.hide(ids(a), on), spots: year => ({ left: 0, spots: lib.spots(year) }),
  // A frame of the year, as a picture in Pictures, Dumpy.
  picture: async (name, how, data) => {
    const n = String(name).replace(/[^\w ,-]/g, '').trim().slice(0, 80) || NAME, b = Buffer.from(String(data), 'base64'); if (b.length > 2e7 || b[0] !== 0xff || b[1] !== 0xd8) throw new Error('That picture could not be saved.');
    const dir = made(); await fsp.mkdir(dir, { recursive: true }); let f = path.join(dir, n + '.jpg'); for (let i = 2; fs.existsSync(f); i++) f = path.join(dir, `${n} (${i}).jpg`); await fsp.writeFile(f, b);
    return path.basename(f);
  },
  shareApps: () => share.apps(), share: (what, how) => { if (!['whatsapp', 'telegram', 'more', 'copy', 'show'].includes(how)) throw new Error('Bad request'); return share.send(what, how); },
  // Photos dragged out of the window land in a chat, a mail or a folder.
  dragOut: async a => { const l = await share.files({ ids: ids(a) }), first = lib.thumbPath(ids(a)[0]); let icon = nativeImage.createEmpty(); try { icon = nativeImage.createFromBuffer(await require('sharp')(first).resize(112, 112, { fit: 'cover' }).png().toBuffer()); } catch { /* no picture of it */ } if (icon.isEmpty()) icon = nativeImage.createFromPath(path.join(__dirname, '..', '..', 'build', 'icon.png')).resize({ width: 64 }); if (!process.env.PHOTO_VAULT_QUIET) win.webContents.startDrag({ files: l, file: l[0], icon }); return l.length; },
  favorite: (a, on) => lib.favorite(ids(a), on), trash: a => lib.setTrashed(ids(a), true), onlyHere: a => ids(a).filter(id => lib.db.get('SELECT phone_deleted_at d FROM media WHERE id=?', id)?.d).length, restore: a => lib.setTrashed(ids(a), false), purge: a => lib.purge(ids(a)),
  albums: () => lib.albums(), albumIds: id => lib.albumIds(Number(id)), createAlbum: n => { if (!String(n).trim()) throw new Error('Give the album a name.'); return lib.createAlbum(n); },
  deleteAlbum: id => lib.deleteAlbum(Number(id)), addToAlbum: (al, a) => lib.addToAlbum(Number(al), ids(a)), removeFromAlbum: (al, a) => lib.removeFromAlbum(Number(al), ids(a)),
  reveal: id => { const r = lib.info(Number(id)); if (r) shell.showItemInFolder(r.path); },
  rescan: () => runJob('rescan', () => lib.rescan()),
  backup: async () => { const f = await pick({ title: 'Choose a drive or folder for the backup', properties: ['openDirectory', 'createDirectory'] }); return f && runJob('backup', s => lib.backup(f, { signal: s, onProgress: p => emit('backup', p) })); },
};
function addFolder(f, name) { const key = 'folder:' + path.resolve(f).toLowerCase(); if (!folders.some(x => x.key === key)) folders.push({ key, name, folder: f, os: 'folder', ready: true }); emit('devices', deviceList()); return key; }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/mp4', '.3gp': 'video/3gpp', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo' };
async function serveFile(file, req, cache) {
  const st = await fsp.stat(file).catch(() => null); if (!st) return new Response(null, { status: 404 });
  const headers = { 'content-type': MIME[ext(file)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'access-control-allow-origin': 'vault://app', 'cache-control': cache ? 'max-age=31536000' : 'no-cache' };
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
  let start = 0, end = st.size - 1, status = 200;
  if (m) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${st.size}` } }); status = 206; headers['content-range'] = `bytes ${start}-${end}/${st.size}`; }
  headers['content-length'] = String(Math.max(0, end - start + 1));
  return new Response(st.size ? Readable.toWeb(fs.createReadStream(file, { start, end })) : null, { status, headers });
}
let peekIdle = null;
async function phoneThumb(key, itemId) {
  const item = phone?.find(key, itemId); if (!item) return null;
  if (item.mediaId && fs.existsSync(lib.thumbPath(item.mediaId))) return lib.thumbPath(item.mediaId);
  const out = path.join(lib.vault, 'phone', `${itemId}.jpg`); if (fs.statSync(out, { throwIfNoEntry: false })?.size) return out;
  const { a, d } = adapterFor(key, peek), p = item.parts[0];
  if (d.folder) {
    const src = await a.thumbSource(p); let b = null;
    if (item.kind === 'photo') b = await sharp(src, { failOn: 'none' }).rotate().resize(480, 480, { fit: 'inside' }).jpeg().toBuffer().catch(() => null);
    b ||= await shellThumb(src).then(x => x && sharp(x).jpeg().toBuffer()).catch(() => null);
    if (!b) return null; await fsp.writeFile(out, b);
  } else {
    const part = `${out}.${Math.random().toString(36).slice(2)}`; // two screens may ask for the same one
    try { await a.thumb(p, part); await fsp.rename(part, out); } finally { await fsp.rm(part, { force: true }).catch(() => {}); }
    clearTimeout(peekIdle); peekIdle = setTimeout(() => peek.stop(), 30000);
  }
  return out;
}
const made = () => path.join(process.env.PHOTO_VAULT_HOME ? app.getPath('userData') : app.getPath('pictures'), NAME); // where finished posts, videos and pictures go
let editor = 0, giving = null; const phoneFile = () => { const f = app.isPackaged ? path.join(process.resourcesPath, 'phone', 'Dumpy-Phone.apk') : path.join(__dirname, '..', '..', 'phone-app', 'build', 'Dumpy-Phone.apk'); if (!fs.existsSync(f)) throw new Error('The phone app file is missing.'); return f; };
// Megabytes that Windows can still hand out to programs.
const room = () => { const m = process.getSystemMemoryInfo(); return Math.round((m.swapFree ?? m.free) / 1024); };
let making = null; const awake = on => { if (making !== null) powerSaveBlocker.stop(making); making = on ? powerSaveBlocker.start('prevent-app-suspension') : null; };
const share = sharing({ exe: path.join(path.dirname(helperExe), 'Share.exe'), lib: () => lib, made, open: u => shell.openExternal(u), show: f => shell.showItemInFolder(f), temp: path.join(app.getPath('temp'), 'Dumpy share'), dry: !!process.env.PHOTO_VAULT_QUIET }); share.clear();
const create = studio({ still: shellStill, room, lib: () => lib, serve: serveFile, show: l => emit('made', l.map(f => path.basename(f))), folder: made,
  awake });
async function handle(req) {
  const u = new URL(req.url), parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  try {
    if (u.host === 'app') {
      const root = path.join(__dirname, '..', '..', 'dist-ui'), f = path.resolve(root, parts.join('/') || 'index.html');
      return f.startsWith(root + path.sep) ? serveFile(f, req) : new Response(null, { status: 403 });
    }
    if (!lib) return new Response(null, { status: 404 });
    if (u.host === 'create') return await create(req, u);
    if (u.host === 'look') return looking?.file && looking.id === parts[0] ? serveFile(looking.show || looking.file, req) : new Response(null, { status: 404 });
    if (u.host === 'phone') { const f = await phoneThumb(parts[0], parts[1]).catch(() => null); return f ? serveFile(f, req, true) : new Response(null, { status: 404 }); }
    const id = Number(parts[0]), r = lib.row(id); if (!r) return new Response(null, { status: 404 });
    if (u.host === 'thumb') return serveFile(lib.thumbPath(id), req, true);
    if (u.host === 'view') {
      if (isHeic(r.name)) { if (!fs.existsSync(lib.previewPath(id))) await lib.heicToJpeg(lib.abs(r.rel_path), lib.previewPath(id)); return serveFile(lib.previewPath(id), req, true); }
      if (r.kind === 'photo' && !['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp'].includes(ext(r.name))) return serveFile(lib.thumbPath(id), req);
      return serveFile(lib.abs(r.rel_path), req);
    }
  } catch { /* fall through */ }
  return new Response(null, { status: 404 });
}

let chromeDark = false;
function applyTheme() {
  nativeTheme.themeSource = config.prefs?.theme || 'dark';
  if (win && !win.isDestroyed()) win.setTitleBarOverlay({ color: '#00000000', symbolColor: chromeDark || nativeTheme.shouldUseDarkColors ? '#F5F5F7' : '#121214', height: 44 });
}
function createWindow(hidden) {
  win = new BrowserWindow({ width: 1360, height: 860, minWidth: 980, minHeight: 640, show: false, backgroundColor: '#09090B', titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#F5F5F7', height: 44 },
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' } });
  win.removeMenu(); applyTheme();
  win.on('app-command', (_e, c) => { if (c === 'browser-backward' || c === 'browser-forward') emit('mouse', c === 'browser-forward' ? 1 : -1); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  // Electron cannot say that a page inside the page has ended, so its process is remembered when it opens.
  win.webContents.on('did-frame-navigate', (_e, url, _c, _s, main, pid, id) => { if (!main && url.startsWith('vault://create/') && !url.includes('/early.html')) editor = webFrameMain.fromId(pid, id)?.osProcessId || 0; });
  // If Windows ends the page itself, it opens again. Copying runs elsewhere and is not touched.
  let ends = 0; win.webContents.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit' || quitting || ++ends > 5) return; giving?.stop(); giving = null; awake(false); setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload(); }, 800); });
  win.once('ready-to-show', () => { if (!hidden) win.show(); });
  win.loadURL('vault://app/index.html');
  win.on('close', e => {
    if (stays() && !quitting) { e.preventDefault(); win.hide(); if (!config.toldHidden) { config.toldHidden = true; saveConfig(); tellDone(`${NAME} is still running`, 'It backs up your phones from here, next to the clock. Right-click it to quit.'); } return; }
    if (!job) return;
    const stay = dialog.showMessageBoxSync(win, { type: 'question', title: `${NAME}`, message: job.kind === 'clean' ? 'Your phone is still being cleaned.' : 'Files are still being copied.', detail: 'You can minimise the window and keep using your laptop. If you quit, everything finished so far is saved and you can continue later.', buttons: ['Keep going', 'Quit'], defaultId: 0, cancelId: 0 }) === 0;
    if (stay) { quitting = false; e.preventDefault(); }
  });
  win.on('closed', () => { win = null; });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => openWindow());
  app.on('before-quit', () => { quitting = true; });
  app.setAppUserModelId('app.photovault.desktop');
  app.whenReady().then(async () => {
    protocol.handle('vault', handle);
    session.defaultSession.setPermissionRequestHandler((_w, perm, cb, _d) => cb(perm === 'fullscreen' || perm === 'media' && _d?.mediaTypes?.length === 1 && _d.mediaTypes[0] === 'audio' && /^vault:\/\/create/.test(_d.requestingUrl || '')));
    try { config = JSON.parse(fs.readFileSync(configFile(), 'utf8')); } catch { config = {}; }
    delete config.error;
    if (process.env.PHOTO_VAULT_ROOT) config.root = path.resolve(process.env.PHOTO_VAULT_ROOT);
    // If the library drive is unplugged, say so instead of starting an empty library.
    if (config.root) { if (fs.existsSync(config.root) || process.env.PHOTO_VAULT_ROOT) await openLibrary(config.root).catch(e => { config.error = e.message; }); else config.error = `Your library at ${config.root} isn't available. Reconnect that drive and reopen ${NAME}, or choose another folder.`; }
    if (process.env.PHOTO_VAULT_SAMPLE) { const k = addFolder(path.resolve(process.env.PHOTO_VAULT_SAMPLE), process.env.PHOTO_VAULT_SAMPLE_NAME || 'Sample phone'); folders.find(f => f.key === k).sample = true; }
    ipcMain.handle('call', async (e, name, args) => {
      if (!e.senderFrame?.url.startsWith('vault://app/') || !Object.hasOwn(api, name)) return { error: 'Not allowed' };
      try { return { value: await api[name](...(args || [])) }; } catch (err) { return { error: err.message || String(err) }; }
    });
    createWindow(process.argv.includes('--hidden') && !!lib); applyBackground(); checkAhead(60000); setInterval(() => checkAhead(1000), 6 * 36e5); pollPhones(); setInterval(pollPhones, 4000); watchPhones(); soon(); setInterval(soon, 60000); if (REAL) setInterval(() => { if (lib) remind(); }, 36e5);
    for (const e of ['resume', 'unlock-screen', 'on-ac']) powerMonitor.on(e, () => { for (const l of lines.values()) l.nudge(); soon(); });
    nativeTheme.on('updated', () => applyTheme());
  });
  app.on('window-all-closed', () => { if (!stays() || quitting) app.quit(); });
  app.on('will-quit', () => { giving?.stop(); job?.c.abort(); scanJob?.c.abort(); for (const b of [bridge, pipe, peek, look]) b.stop(); for (const l of lines.values()) l.stop(); for (const id of [...wifiLinks.keys()]) dropLink(id); });
}
