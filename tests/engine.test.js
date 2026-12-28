const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const sharp = require('sharp');
const { Library, safeName } = require('../src/main/engine/library');
const { PhoneEngine } = require('../src/main/engine/phone');
const { FolderAdapter } = require('../src/main/devices/folder');
const { pickDate, fromName } = require('../src/main/engine/dates');
const { openDb } = require('../src/main/engine/db');

const base = process.env.PV_TEST_DIR || os.tmpdir();
async function setup(t) {
  const dir = fs.mkdtempSync(path.join(base, 'pv-')), phone = path.join(dir, 'phone', 'DCIM');
  fs.mkdirSync(phone, { recursive: true });
  const jpg = async (name, c, when) => { const f = path.join(phone, name); await sharp({ create: { width: 60, height: 40, channels: 3, background: c } }).jpeg().toFile(f); if (when) fs.utimesSync(f, new Date(when), new Date(when)); return f; };
  const lib = new Library(path.join(dir, 'lib')), eng = new PhoneEngine(lib);
  const adapter = new FolderAdapter(path.join(dir, 'phone'), { remove: f => fs.promises.rm(f) });
  t.after(async () => { await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  return { dir, phone, jpg, lib, eng, adapter, ids: async () => (await eng.scan('d', adapter)).items };
}
const all = i => i.map(x => x.id);

test('dates: names, bad dates, precedence', () => {
  assert.equal(fromName('IMG_20240131_123456.jpg').at, '2024-01-31T12:34:56');
  assert.equal(fromName('WhatsApp Image 2023-07-04 at 09.08.07.jpeg').at, '2023-07-04T09:08:07');
  assert.equal(fromName('Screenshot_2024-02-29-10-11-12.png').at, '2024-02-29T10:11:12');
  assert.equal(fromName('IMG-20240131-WA0001.jpg').dayOnly, true);
  assert.equal(fromName('IMG_20230231_101010.jpg'), null);
  assert.equal(fromName('IMG_4821.HEIC'), null);
  assert.equal(pickDate({ exif: '2020:05:06 07:08:09', name: 'IMG_20240131_123456.jpg' }).at, '2020-05-06T07:08:09');
  assert.equal(pickDate({ exif: '2026-12-24T02:35:00', name: 'VID_20240727_181200.mp4', video: true }).at, '2024-07-27T18:12:00');
  assert.equal(pickDate({ exif: '0000:00:00 00:00:00', name: 'x.jpg', mtime: '2021-01-02T03:04:05' }).source, 'file');
});
test('unsafe filenames are cleaned', () => {
  assert.equal(safeName('..\\..\\evil.jpg'), 'evil.jpg'); assert.equal(safeName('CON.jpg'), '_CON.jpg'); assert.equal(safeName('a:b?.jpg'), 'a_b_.jpg');
});
test('import: dated folders, dedupe, collisions, incremental', async t => {
  const s = await setup(t);
  const a = await s.jpg('IMG_20240131_123456.jpg', 'red'); await s.jpg('IMG_20240201_000000.jpg', 'blue');
  fs.mkdirSync(path.join(s.phone, 'x')); fs.copyFileSync(a, path.join(s.phone, 'x', 'copy.jpg')); await s.jpg('x/IMG_20240131_123456.jpg', 'green');
  const r = await s.eng.import('d', s.adapter, all(await s.ids()));
  assert.equal(r.copied, 3); assert.equal(r.duplicates, 1); assert.equal(r.failed.length, 0);
  const day = path.join(s.lib.root, 'me', '2024', '01', '31');
  assert.deepEqual(fs.readdirSync(day).sort(), ['IMG_20240131_123456 (2).jpg', 'IMG_20240131_123456.jpg']);
  const again = await s.eng.import('d', s.adapter, all(await s.ids()));
  assert.equal(again.copied + again.duplicates, 0); assert.equal(again.skipped, 4);
  await s.lib.whenIdle(); assert.ok(s.lib.timeline().every(x => x[10] === 1));
});
test('cable pulled midway, then resumed', async t => {
  const s = await setup(t); for (let i = 0; i < 5; i++) await s.jpg(`IMG_2024010${i + 1}_101010.jpg`, `rgb(${i * 40},9,9)`);
  const ids = all(await s.ids()); let n = 0; const real = s.adapter.pull.bind(s.adapter);
  s.adapter.pull = async (...a) => { if (++n === 3) throw new Error('DEVICE_GONE'); return real(...a); };
  const r = await s.eng.import('d', s.adapter, ids); assert.equal(r.status, 'interrupted'); assert.equal(r.copied, 2);
  s.adapter.pull = real; const r2 = await s.eng.import('d', s.adapter, ids);
  assert.equal(r2.copied, 3); assert.equal(s.lib.timeline().length, 5); assert.equal(fs.readdirSync(s.lib.incoming).length, 0);
});
test('a corrupted or short transfer is rejected', async t => {
  const s = await setup(t); await s.jpg('a.jpg', 'red'); await s.jpg('b.jpg', 'blue'); const real = s.adapter.pull.bind(s.adapter);
  s.adapter.pull = async (p, d, o) => { const r = await real(p, d, o); if (p.name === 'a.jpg') { const b = fs.readFileSync(d); b[50] ^= 255; fs.writeFileSync(d, b); return r; } return { ...r, size: r.size - 1 }; };
  const r = await s.eng.import('d', s.adapter, all(await s.ids())); assert.equal(r.copied, 0); assert.equal(r.failed.length, 2); assert.equal(s.lib.timeline().length, 0);
});
test('clean: refuses anything without a healthy laptop copy', async t => {
  const s = await setup(t); const f = {}; for (const [n, c] of [['ok', 'red'], ['new', 'blue'], ['damaged', 'green'], ['missing', 'pink'], ['trashed', 'gold'], ['changed', 'cyan']]) f[n] = await s.jpg(n + '.jpg', c, '2024-03-01T10:00:00');
  let items = await s.ids(); const id = n => items.find(i => i.name === n + '.jpg').id;
  await s.eng.import('d', s.adapter, items.filter(i => i.name !== 'new.jpg').map(i => i.id)); await s.lib.whenIdle();
  const row = n => s.lib.db.get('SELECT * FROM media WHERE name=?', n + '.jpg');
  fs.writeFileSync(s.lib.abs(row('damaged').rel_path), 'junk'); fs.rmSync(s.lib.abs(row('missing').rel_path)); s.lib.setTrashed([row('trashed').id], true);
  const all6 = Object.keys(f).map(id); fs.appendFileSync(f.changed, 'edited');
  const r = await s.eng.clean('d', s.adapter, all6);
  assert.equal(r.deleted, 1); assert.equal(r.kept.length, 5); assert.equal(fs.existsSync(f.ok), false);
  for (const n of ['new', 'damaged', 'missing', 'trashed', 'changed']) assert.ok(fs.existsSync(f[n]), n + ' must stay on the phone');
  assert.ok(row('ok').phone_deleted_at);
});
test('clean: a proven copy is not read again, a touched one is', async t => {
  const s = await setup(t); const f = {}; for (const [n, c] of [['a', 'red'], ['b', 'blue'], ['c', 'green'], ['d', 'pink']]) f[n] = await s.jpg(n + '.jpg', c, '2024-03-01T10:00:00');
  const items = await s.ids(), id = n => items.find(i => i.name === n + '.jpg').id; await s.eng.import('d', s.adapter, all(items)); await s.lib.whenIdle();
  const row = n => s.lib.db.get('SELECT * FROM media WHERE name=?', n + '.jpg'), abs = n => s.lib.abs(row(n).rel_path); let read = 0; const prove = s.lib.prove.bind(s.lib); s.lib.prove = (...a) => { read++; return prove(...a); };
  assert.ok(row('a').proof); let r = await s.eng.clean('d', s.adapter, [id('a')]); assert.equal(r.deleted, 1); assert.equal(read, 0, 'proven at the copy, so no second read');
  // One flipped byte with the date put back must still be noticed.
  const st = fs.statSync(abs('b')), b = fs.readFileSync(abs('b')); b[40] ^= 1; fs.writeFileSync(abs('b'), b); fs.utimesSync(abs('b'), st.atime, st.mtime);
  r = await s.eng.clean('d', s.adapter, [id('b')]); assert.equal(r.deleted, 0); assert.equal(read, 1); assert.ok(fs.existsSync(f.b)); assert.equal(row('b').proof, '');
  r = await s.eng.clean('d', s.adapter, [id('b')]); assert.equal(r.deleted, 0, 'still refused the second time');
  s.lib.db.run('UPDATE media SET proved_at=? WHERE id=?', Date.now() - 15 * 864e5, row('c').id); r = await s.eng.clean('d', s.adapter, [id('c')]); assert.equal(r.deleted, 1); assert.equal(read, 3, 'an old proof is renewed');
  s.lib.db.run('UPDATE media SET proof=NULL WHERE id=?', row('d').id); assert.deepEqual(await s.lib.proveAhead(), { checked: 1, bad: 0 }); r = await s.eng.clean('d', s.adapter, [id('d')]); assert.equal(r.deleted, 1); assert.equal(read, 3);
});
test('clean: groups over the cable keep exact books when it is pulled', async t => {
  const s = await setup(t); for (let i = 0; i < 8; i++) await s.jpg(`IMG_2024010${i + 1}_101010.jpg`, `rgb(${i * 30},9,9)`); const items = await s.ids(); await s.eng.import('d', s.adapter, all(items)); await s.lib.whenIdle();
  let left = 5; s.adapter.deleteBatch = async (parts, on) => { for (const p of parts) { if (!left--) throw new Error('DEVICE_GONE'); on(p, await s.adapter.delete(p)); } };
  let r = await s.eng.clean('d', s.adapter, all(items)); assert.equal(r.status, 'interrupted'); assert.equal(r.deleted, 5); assert.equal(r.kept.length, 0); assert.equal(fs.readdirSync(s.phone).length, 3);
  assert.equal(s.lib.db.get('SELECT COUNT(*) n FROM media WHERE phone_deleted_at IS NOT NULL').n, 5); left = 99; r = await s.eng.clean('d', s.adapter, all((await s.ids()))); assert.equal(r.deleted, 3); assert.equal(r.status, 'done');
});
test('re-import repairs a damaged library file', async t => {
  const s = await setup(t); const f = await s.jpg('a.jpg', 'red'); await s.eng.import('d', s.adapter, all(await s.ids())); await s.lib.whenIdle();
  const p = s.lib.abs(s.lib.db.get('SELECT * FROM media').rel_path); fs.writeFileSync(p, 'junk');
  await s.eng.scan('other', s.adapter); const items = [...s.eng.scans.get('other').keys()]; await s.eng.import('other', s.adapter, items);
  assert.deepEqual(fs.readFileSync(p), fs.readFileSync(f));
});
test('live photo pair moves as one', async t => {
  const s = await setup(t); await s.jpg('IMG_1.jpg', 'red'); fs.writeFileSync(path.join(s.phone, 'IMG_1.MOV'), Buffer.alloc(500, 3));
  const items = await s.ids(); assert.equal(items.length, 1); assert.ok(items[0].live);
  await s.eng.import('d', s.adapter, all(items)); const tl = s.lib.timeline(); assert.equal(tl.length, 1); assert.ok(tl[0][11]);
  const r = await s.eng.clean('d', s.adapter, all(items)); assert.equal(r.deleted, 1); assert.equal(fs.readdirSync(s.phone).length, 0);
});
test('an iPhone: Live Photos, edits and month folders; one delete removes both halves', async t => {
  const s = await setup(t), d = path.join(s.phone, '202612__'); fs.mkdirSync(d); const put = async (n, c) => sharp({ create: { width: 60, height: 40, channels: 3, background: c } }).jpeg().toFile(path.join(d, n));
  await put('IMG_0001.JPG', 'red'); fs.writeFileSync(path.join(d, 'IMG_0001.MOV'), Buffer.alloc(900, 1)); await put('IMG_E0001.JPG', 'pink'); fs.writeFileSync(path.join(d, 'IMG_0001.AAE'), '<plist/>'); fs.writeFileSync(path.join(d, 'IMG_0002.MOV'), Buffer.alloc(700, 2)); await put('IMG_0003.PNG', 'green');
  const items = await s.ids(); assert.equal(items.length, 4, 'pair, edit, video, screenshot'); assert.equal(items.filter(i => i.live).length, 1); const r = await s.eng.import('d', s.adapter, all(items)); assert.equal(r.failed.length, 0); await s.lib.whenIdle(); assert.equal(s.lib.timeline().length, 4);
  s.adapter.deleteBatch = async (parts, on) => { for (const p of parts) { const x = await s.adapter.delete(p); if (x === 'deleted' && /IMG_0001\.JPG$/.test(p.path)) fs.rmSync(path.join(d, 'IMG_0001.MOV')); on(p, x); } };
  const c = await s.eng.clean('d', s.adapter, all(items)); assert.equal(c.status, 'done'); assert.equal(c.deleted, 4); assert.equal(c.kept.length, 0); assert.deepEqual(fs.readdirSync(d), ['IMG_0001.AAE']); assert.equal((await s.ids()).filter(i => i.state === 'new').length, 0);
});
test('trash, restore, purge, backup', async t => {
  const s = await setup(t); await s.jpg('a.jpg', 'red'); await s.jpg('b.jpg', 'blue'); await s.eng.import('d', s.adapter, all(await s.ids())); await s.lib.whenIdle();
  const b = await s.lib.backup(path.join(s.dir, 'ext')); assert.equal(b.copied, 2); assert.equal((await s.lib.backup(path.join(s.dir, 'ext'))).copied, 0);
  await assert.rejects(s.lib.backup(s.lib.root));
  const id = s.lib.timeline()[0][0]; await s.lib.purge([id]); assert.equal(s.lib.timeline().length, 2, 'purge ignores items not in trash');
  s.lib.setTrashed([id], true); assert.equal(s.lib.timeline().length, 1); s.lib.setTrashed([id], false); assert.equal(s.lib.timeline().length, 2);
  s.lib.setTrashed([id], true); assert.equal(await s.lib.purge([id]), 1);
  assert.equal((await s.ids()).filter(i => i.state === 'removed').length, 1);
});
test('database refuses newer versions', () => {
  const f = path.join(fs.mkdtempSync(path.join(base, 'pv-')), 'x.db'); const d = openDb(f); d.raw.exec('PRAGMA user_version=99'); d.close(); assert.throws(() => openDb(f), /newer/); fs.rmSync(path.dirname(f), { recursive: true, force: true });
});
