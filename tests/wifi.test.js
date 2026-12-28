// Runs the phone app's real server on this computer (Java needed) and talks to it over TLS, as the laptop does.
const test = require('node:test'), { describe } = test, assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), net = require('node:net'), crypto = require('node:crypto'), readline = require('node:readline');
const { spawn, spawnSync } = require('node:child_process');
const { Library } = require('../src/main/engine/library'), { PhoneEngine } = require('../src/main/engine/phone'), { FolderAdapter } = require('../src/main/devices/folder');
const { WifiAdapter, Link, find, hello, pair } = require('../src/main/devices/wifi');

const base = process.env.PV_TEST_DIR || os.tmpdir(), app = path.join(__dirname, '..', 'phone-app'), out = fs.mkdtempSync(path.join(base, 'pvw-'));
const core = path.join(app, 'src', 'app', 'photovault', 'phone', 'core'), built = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out, ...fs.readdirSync(core).map(f => path.join(core, f)), path.join(app, 'test', 'FakePhone.java')], { encoding: 'utf8' });
const skip = built.error ? 'javac not found' : false; if (!skip) assert.equal(built.status, 0, built.stderr);
test.after(() => fs.rmSync(out, { recursive: true, force: true }));

async function setup(t) {
  const dir = fs.mkdtempSync(path.join(base, 'pvw-')), root = path.join(dir, 'phone'), cam = path.join(root, 'DCIM', 'Camera'); fs.mkdirSync(cam, { recursive: true });
  const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const proc = spawn('java', ['-cp', out, 'FakePhone', root, String(port)]), rl = readline.createInterface({ input: proc.stdout }), wait = []; rl.on('line', l => wait.shift()?.(l)); proc.stderr.on('data', d => console.error(String(d)));
  const next = () => new Promise(r => wait.push(r)), say = c => { const n = next(); proc.stdin.write(c + '\n'); return n; }; assert.equal(await next(), 'ready');
  const lib = new Library(path.join(dir, 'lib')), events = [], eng = new PhoneEngine(lib, (type, data) => events.push({ type, data })), adapters = [];
  t.after(async () => { adapters.forEach(a => a.close()); proc.kill(); await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const file = (name, size = 5000, when = '2023-04-05T06:07:08') => { const f = path.join(cam, name); fs.writeFileSync(f, crypto.randomBytes(size)); fs.utimesSync(f, new Date(when), new Date(when)); return f; };
  const address = `127.0.0.1:${port}`, join = async () => { const p = await pair(address, await say('code'), 'My laptop'), a = new WifiAdapter(p); adapters.push(a); return a; };
  return { root, cam, address, say, lib, eng, events, file, join, adapters };
}
const all = r => r.items.map(i => i.id);

describe('Wi-Fi', { concurrency: 3 }, () => {
test('pairing: right code only, one use, both sides proven', { skip }, async t => {
  const s = await setup(t); assert.equal((await hello(s.address)).pairing, false); await assert.rejects(pair(s.address, 'ABCDEFGH'), /NO_CODE/);
  const code = await s.say('code'); assert.match(code, /^[A-Z2-9]{8}$/); assert.equal((await find({ only: [s.address, '127.0.0.1:9'] })).length, 1);
  await assert.rejects(pair(s.address, code === 'AAAAAAAA' ? 'BBBBBBBB' : 'AAAAAAAA'), /WRONG_CODE/);
  const p = await pair(s.address, code.slice(0, 4).toLowerCase() + ' ' + code.slice(4)); assert.equal(p.name, 'Test "phone" é'); await assert.rejects(pair(s.address, code), /NO_CODE/);
  const a = new WifiAdapter(p); s.adapters.push(a); assert.equal((await a.ready()).problem, null);
});
test('a code read from the laptop screen pairs, and the phone says it was read', { skip }, async t => {
  const s = await setup(t); await s.say('code'); assert.equal((await hello(s.address)).scanned, false); await s.say('scanned K7MWP3XR'); assert.equal((await hello(s.address)).scanned, true);
  const p = await pair(s.address, 'K7MWP3XR'); assert.ok(p.token); const h = await hello(s.address); assert.equal(h.pairing, false); assert.equal(h.scanned, false);
  await s.say('code'); await s.say('scanned K7MWP3XR'); for (let i = 0; i < 6; i++) await assert.rejects(pair(s.address, 'AAAAAAAA'), /WRONG_CODE/); assert.equal((await hello(s.address)).scanned, false);
});
test('the year goes to the phone: all in the list, pictures only of what has left it', { skip }, async t => {
  const { yearRows, giveYear } = require('../src/main/year'), sharp = require('sharp'), s = await setup(t), now = new Date(2026, 11, 27), a = await s.join();
  for (let i = 0; i < 40; i++) { const f = s.file(`IMG_${i}.jpg`, 10, `2026-0${1 + i % 4}-05T06:${10 + i}:08`), when = fs.statSync(f).mtime; fs.writeFileSync(f, await sharp({ create: { width: 1600, height: 900, channels: 3, background: { r: i * 6, g: 90, b: 200 - i } } }).jpeg().toBuffer()); fs.utimesSync(f, when, when); }
  const old = s.file('old.jpg', 900, '2024-04-05T06:07:08'); assert.ok(old); await s.eng.import('w', a, all(await s.eng.scan('w', a))); await s.lib.whenIdle(); s.lib.db.run("UPDATE media SET date_source='file' WHERE date_source='guess'");
  const line = { post: (p, body = '') => a.link.json(p, { method: 'POST', body }) }, ids = s.lib.db.all('SELECT id FROM media WHERE name<>? ORDER BY id', 'old.jpg').map(r => r.id), here = new Set(ids.slice(0, 30)), who = 1;
  const rows = yearRows(s.lib, who, here, now); assert.equal(rows.length, 40); assert.equal(rows.filter(r => r[10]).length, 10); assert.equal(await giveYear({ line, lib: s.lib, who, here, have: '', now }), 10); assert.equal(await s.say('year'), '40 10 40');
  const m = await a.link.json('/watch?seen=-1&wait=0'); assert.equal(m.year.length, 40); assert.equal(await giveYear({ line, lib: s.lib, who, here, have: m.year, now }), null);
  // Five more leave the phone: only their pictures travel. One comes back into view: its copy goes.
  const less = new Set([...here].slice(5)); assert.equal(await giveYear({ line, lib: s.lib, who, here: less, have: m.year, now }), 5); less.add(ids[39]); assert.equal(await giveYear({ line, lib: s.lib, who, here: less, have: '', now }), 0); assert.equal(await s.say('year'), '40 14 40');
  await assert.rejects(line.post('/yearpic?id=../x', Buffer.alloc(200, 255)), /Bad request/); await assert.rejects(line.post('/yearpic?id=7', Buffer.from('not a picture'.repeat(20))), /Bad request/);
});
test('the numbers of the year arrive before the pictures, so a phone that leaves early still counts them', { skip }, async t => {
  const { giveYear } = require('../src/main/year'), s = await setup(t), now = new Date(2026, 11, 27), a = await s.join(), sharp = require('sharp');
  for (let i = 0; i < 12; i++) { const f = s.file(`IMG_${i}.jpg`, 10, `2026-03-05T06:${10 + i}:08`), when = fs.statSync(f).mtime; fs.writeFileSync(f, await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: i * 20, g: 90, b: 20 } } }).jpeg().toBuffer()); fs.utimesSync(f, when, when); }
  await s.eng.import('w', a, all(await s.eng.scan('w', a))); await s.lib.whenIdle(); s.lib.db.run("UPDATE media SET date_source='file' WHERE date_source='guess'");
  let sent = 0, bad = 0; const real = (p, body = '') => a.link.json(p, { method: 'POST', body }), base = { lib: s.lib, who: 1, here: new Set(), now, have: '' };
  await giveYear({ ...base, line: { post: (p, b) => { if (p.startsWith('/yearpic') && ++sent > 2) throw Object.assign(new Error('gone')); return real(p, b); } } }).catch(() => {});
  assert.equal((await s.say('year')).split(' ')[0], '12'); const half = (await a.link.json('/watch?seen=-1&wait=0')).year; assert.ok(half);
  // It is asked again and finishes; one picture the phone refuses does not hold up the rest.
  assert.equal(await giveYear({ ...base, have: half, line: { post: (p, b) => { if (p.startsWith('/yearpic') && !bad++) throw new Error('refused'); return real(p, b); } } }), 9);
  const m = (await a.link.json('/watch?seen=-1&wait=0')).year; assert.notEqual(m, half); assert.equal(await giveYear({ ...base, have: m, line: { post: real } }), null);
});
test('five wrong codes change the code', { skip }, async t => {
  const s = await setup(t), code = await s.say('code'); for (let i = 0; i < 6; i++) await assert.rejects(pair(s.address, 'AAAAAAAA'), /WRONG_CODE/); await assert.rejects(pair(s.address, code), /WRONG_CODE/);
});
test('no token, a wrong token or another certificate gets nothing', { skip }, async t => {
  const s = await setup(t); s.file('a.jpg'); const a = await s.join();
  for (const token of [null, 'x'.repeat(64)]) { const l = new Link(s.address, { token }); for (const u of ['/scan', '/ready', '/file?id=x']) await assert.rejects(l.open(u), /UNPAIRED/); l.close(); }
  const l = new Link(s.address, { fp: '0'.repeat(64), token: a.link.token }); await assert.rejects(l.open('/ready'), /NOT_THIS_PHONE/); l.close();
  await a.link.json('/unpair', { method: 'POST' }); await assert.rejects(a.ready(), /UNPAIRED/);
});
test('scan and copy over Wi-Fi, dates and bytes intact, then nothing left to do', { skip }, async t => {
  const s = await setup(t), f = s.file('IMG_20230405_060708.jpg'), big = s.file('ünï #1 & 50%.mp4', 3e6); s.file('b.jpg', 0); fs.rmSync(path.join(s.cam, 'b.jpg')); const a = await s.join();
  const r = await s.eng.import('w', a, all(await s.eng.scan('w', a))); assert.equal(r.status, 'done'); assert.equal(r.copied, 2); assert.deepEqual(r.failed, []);
  const rows = s.lib.db.all('SELECT * FROM media ORDER BY size'); assert.deepEqual(fs.readFileSync(s.lib.abs(rows[0].rel_path)), fs.readFileSync(f)); assert.deepEqual(fs.readFileSync(s.lib.abs(rows[1].rel_path)), fs.readFileSync(big)); assert.equal(rows[0].taken_at, '2023-04-05T06:07:08');
  assert.ok((await s.eng.scan('w', a)).items.every(i => i.state === 'safe'));
});
test('a dropped connection goes on where it stopped', { skip }, async t => {
  const s = await setup(t), f = s.file('v.mp4', 2e6), a = await s.join(); await s.say('cut 2'); const r = await s.eng.import('w', a, all(await s.eng.scan('w', a)));
  assert.equal(r.copied, 1); assert.deepEqual(fs.readFileSync(s.lib.abs(s.lib.db.get('SELECT rel_path p FROM media').p)), fs.readFileSync(f));
});
test('files copied over the cable are known over Wi-Fi without copying', { skip }, async t => {
  const s = await setup(t); s.file('a.jpg'); s.file('b.jpg'); const cable = new FolderAdapter(path.dirname(s.root)); // paths start with a storage name, as over USB
  const scan = cable.scan.bind(cable); cable.scan = o => scan({ ...o, onItems: l => o.onItems(l.filter(x => x.path.startsWith('phone\\'))) });
  await s.eng.import('usb', cable, all(await s.eng.scan('usb', cable))); const a = await s.join(); let r = await s.eng.scan('w', a); assert.deepEqual(r.items.map(i => i.state), ['safe', 'safe']);
  // Same contents under another name: the phone's checksum settles it, nothing is sent.
  fs.copyFileSync(path.join(s.cam, 'a.jpg'), path.join(s.cam, 'renamed.jpg')); r = await s.eng.scan('w', a); let pulls = 0; const pull = a.pull.bind(a); a.pull = (...x) => { pulls++; return pull(...x); };
  const i = await s.eng.import('w', a, all(r)); assert.equal(i.duplicates, 1); assert.equal(pulls, 0); assert.equal(s.lib.timeline().length, 2);
});
test('delete: only healthy, unchanged, allowed files go', { skip }, async t => {
  const s = await setup(t); for (const n of ['ok', 'damaged', 'edited', 'new']) s.file(n + '.jpg'); const a = await s.join(), scan = await s.eng.scan('w', a), id = n => scan.items.find(i => i.name === n + '.jpg').id;
  await s.eng.import('w', a, ['ok', 'damaged', 'edited'].map(id)); const row = s.lib.db.get("SELECT rel_path p FROM media WHERE name='damaged.jpg'"); await s.lib.whenIdle(); fs.writeFileSync(s.lib.abs(row.p), 'junk');
  // Same size and same time as the backed-up file, different contents: only reading the phone's copy can tell.
  s.file('edited.jpg'); await s.say('refuse'); let r = await s.eng.clean('w', a, all(scan)); assert.equal(r.deleted, 0); assert.equal(r.kept.find(k => k.name === 'ok.jpg').reason, 'Not allowed on the phone'); assert.equal(fs.readdirSync(s.cam).length, 4);
  await s.say('allow'); r = await s.eng.clean('w', a, all(scan)); assert.equal(r.deleted, 1); assert.deepEqual(fs.readdirSync(s.cam).sort(), ['damaged.jpg', 'edited.jpg', 'new.jpg']); assert.equal(r.kept.length, 3);
  assert.ok(s.events.some(e => e.type === 'clean' && e.data.asking === 1));
});
test('a screen full of thumbnails does not swamp the phone', { skip }, async t => {
  const s = await setup(t); for (let i = 0; i < 60; i++) s.file(`p${i}.jpg`, 20000); const a = await s.join(), l = []; await a.scan({ onItems: x => l.push(...x), onProgress() {} });
  const real = a.link.agent.createConnection; let made = 0; a.link.agent.createConnection = (...x) => { made++; return real(...x); };
  await Promise.all(l.map((x, i) => a.thumb(x, path.join(s.root, '..', `t${i}`)))); assert.equal(l.length, 60); assert.ok(made <= 12, `${made} connections`);
  const stop = new AbortController(), late = l.map(x => a.link.open(a.at('file', x), { signal: stop.signal }).then(r => r.resume(), () => {})); stop.abort(); await Promise.all(late); assert.equal((await a.ready()).problem, null); // cancelled requests give their place back
});
test('live: only new photos are asked for, and receipts name what is verified', { skip }, async t => {
  const s = await setup(t); for (let i = 0; i < 5; i++) s.file(`p${i}.jpg`); const a = await s.join(), l = a.link, watch = () => l.json('/watch?seen=-1&wait=0'); let m = await watch(); assert.equal(m.got, 0);
  const line = { link: l, got: require('../src/main/devices/wifi').Line.prototype.got }, safe = []; s.eng.onSafe = (_d, p) => safe.push(`${p.uid} ${p.modified}`); await s.eng.import('w', a, all(await s.eng.scan('w', a))); await line.got(safe, true); assert.equal((await watch()).got, 5);
  s.file('new.jpg'); let scans = 0; const scan = a.scan.bind(a); a.scan = (...x) => { scans++; return scan(...x); }; const files = await a.recent(m.mark); assert.deepEqual(files.map(f => f.name), ['new.jpg']);
  const fresh = await s.eng.merge('w', files); assert.equal(fresh.length, 1); safe.length = 0; const r = await s.eng.import('w', a, fresh); assert.equal(r.copied, 1); assert.equal(scans, 0); assert.equal(safe.length, 1); await line.got(safe, false); assert.equal((await watch()).got, 6); assert.match(await s.say('got'), /new\.jpg/);
  assert.equal(await a.recent('something else'), null); assert.deepEqual(await s.eng.merge('w', await a.recent((await watch()).mark)), []); assert.ok(s.eng.states('w').every(x => x[1] === 'safe')); assert.equal(s.eng.states('w').length, 6);
  await line.got(safe, true); assert.equal((await watch()).got, 1, 'a full list replaces the old one');
});
test('missing permission on the phone is explained', { skip }, async t => { const s = await setup(t), a = await s.join(); await s.say('problem Allow photos'); await assert.rejects(s.eng.scan('w', a), /Allow photos/); });
});
test('the open line: news at once, wishes until answered, status to the phone, loss and return', { skip }, async t => {
  const s = await setup(t); s.file('a.jpg'); const a = await s.join(), seen = [], lost = []; let gone = 0; const line = new (require('../src/main/devices/wifi').Line)({ target: () => ({ address: s.address, fp: a.link.fp, token: a.link.token }), onState: m => seen.push(m), onLost: () => lost.push(1), onGone: () => gone++, onAddress() {}, look: async () => null }); t.after(() => line.stop());
  const until = async (f, ms = 8000) => { const e = Date.now() + ms; while (!f()) { if (Date.now() > e) assert.fail('too slow: ' + f); await new Promise(r => setTimeout(r, 20)); } };
  await until(() => seen.length === 1); assert.equal(seen[0].charging, false); await new Promise(r => setTimeout(r, 600)); assert.equal(seen.length, 1, 'quiet while nothing happens');
  s.file('b.jpg'); let t0 = Date.now(); await s.say('ring'); await until(() => seen.length === 2); assert.ok(Date.now() - t0 < 1000); assert.notEqual(seen[1].mark, seen[0].mark); await s.say('charger on'); await until(() => seen.at(-1).charging === true);
  await s.say('ask backup 17'); await until(() => seen.at(-1).asks.backup === '17'); await line.tell({ last: 5, 'done.backup': '16' }); await s.say('ring'); await until(() => seen.at(-1).asks.backup === '17'); await line.tell({ last: 6, 'done.backup': '17' }); const n = seen.length; await s.say('ring'); await until(() => seen.length > n && !seen.at(-1).asks.backup); assert.deepEqual(seen.at(-1).asks, {}); assert.equal(await s.say('told'), '{last=6}');
  // Settings changed on the phone wait for the laptop, and only the very change it answers is done with.
  await s.say('ask plan daily,6,21:00,0,0,photos,41'); await until(() => seen.at(-1).asks.plan === 'daily,6,21:00,0,0,photos,41'); await s.say('ask plan off,6,21:00,0,0,all,42'); await until(() => seen.at(-1).asks.plan?.endsWith('42')); await line.tell({ 'done.plan': 'daily,6,21:00,0,0,photos,41' }); await s.say('ring'); const k = seen.length; await s.say('ring'); await until(() => seen.length > k || seen.at(-1).asks.plan?.endsWith('42')); assert.ok(seen.at(-1).asks.plan.endsWith('42')); await line.tell({ 'done.plan': 'off,6,21:00,0,0,all,42' }); await s.say('charger off'); await until(() => seen.at(-1).charging === false && !seen.at(-1).asks.plan);
  await a.link.json('/unpair', { method: 'POST' }); await s.say('ring'); await until(() => gone === 1);
});
