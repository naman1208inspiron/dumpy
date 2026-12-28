const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { Library } = require('../src/main/engine/library'), { PhoneEngine } = require('../src/main/engine/phone'), { FolderAdapter } = require('../src/main/devices/folder'), { removeOriginals, ready } = require('../src/main/engine/originals'), { cloudOf, readEntry } = require('../src/main/bin');
const sum = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// Files of random bytes: whether a picture can be drawn does not matter for copying and deleting.
const put = (f, n = 4000, when = '2021-01-02T10:00:00') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, crypto.randomBytes(n)); fs.utimesSync(f, new Date(when), new Date(when)); return f; };
async function setup(t, names = { 'a.jpg': 5000, 'Goa 2019/b.jpg': 6000, 'Goa 2019/Best/c.mp4': 9000 }) {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvo-')), from = path.join(dir, 'Family'), can = path.join(dir, 'bin'), lib = new Library(path.join(dir, 'lib')), phone = new PhoneEngine(lib), key = 'folder:' + from.toLowerCase(); fs.mkdirSync(can);
  t.after(async () => { await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); }); for (const [n, s] of Object.entries(names)) put(path.join(from, n), s); fs.writeFileSync(path.join(from, 'notes.txt'), 'mine'); lib.savePhone(key, { name: 'Family', os: 'folder' });
  const look = async (a = new FolderAdapter(from)) => { await phone.scan(key, a); return { a, same: await phone.owned(key, a) }; }, run = async () => { const { a } = await look(); return phone.import(key, a, phone.fresh(key), { loose: true }); };
  // A pretend Recycle Bin that remembers where things came from.
  const binned = new Map(), bin = { cap: 1e9, async look() { return this; }, room() { return this.cap - [...binned.values()].reduce((n, b) => n + b.size, 0); }, async has(f, s) { return binned.get(f)?.size === s; } };
  const trash = async f => { const to = path.join(can, String(binned.size)); const size = fs.statSync(f).size, hash = sum(f); fs.renameSync(f, to); binned.set(f, { size, hash, to }); };
  const clear = (o = {}) => removeOriginals({ lib, phone, key, root: from, bin, trash, ...o }), left = () => fs.readdirSync(from, { recursive: true }).filter(f => fs.statSync(path.join(from, f)).isFile()).map(f => f.replaceAll('\\', '/')).sort(), copy = n => { const r = lib.db.get('SELECT * FROM media WHERE name=?', n); return lib.abs(r.rel_path); };
  return { dir, from, lib, phone, key, look, run, binned, bin, trash, clear, left, copy };
}
test('every original that goes has the same bytes in the library, and nothing else goes', async t => {
  const s = await setup(t); assert.equal((await s.run()).copied, 3); const r = await s.clear();
  assert.equal(r.status, 'done'); assert.equal(r.removed.length, 3); assert.equal(r.bytes, 20000); assert.deepEqual(s.left(), ['notes.txt'], 'other files stay'); assert.ok(fs.existsSync(path.join(s.from, 'Goa 2019', 'Best')), 'folders stay');
  for (const x of r.removed) { const m = s.lib.info(x.id); assert.equal(sum(m.path), s.binned.get(x.from).hash); assert.equal(m.hash, sum(m.path)); assert.ok(m.folders[0].gone); assert.ok(m.phone_deleted_at, 'known to be the only copy'); }
});
test('a damaged, missing or trashed copy keeps its original', async t => {
  const s = await setup(t); await s.run(); const f = s.copy('a.jpg'), b = fs.readFileSync(f), st = fs.statSync(f); b[100] ^= 1; fs.writeFileSync(f, b); fs.utimesSync(f, st.atime, st.mtime); fs.rmSync(s.copy('b.jpg')); s.lib.setTrashed([s.lib.db.get("SELECT id FROM media WHERE name='c.mp4'").id], true);
  assert.equal(ready(s.phone, s.key).others, 1); const r = await s.clear(); assert.equal(r.removed.length, 0); assert.deepEqual(r.kept.map(k => k.why), ['copy', 'copy']); assert.equal(s.left().length, 4);
});
test('an original that changed stays, even when its size and date look the same', async t => {
  const s = await setup(t); await s.run(); const f = path.join(s.from, 'a.jpg'), st = fs.statSync(f); fs.writeFileSync(f, crypto.randomBytes(5000)); fs.utimesSync(f, st.atime, st.mtime); put(path.join(s.from, 'Goa 2019/b.jpg'), 7000); put(path.join(s.from, 'new.jpg'), 100);
  const r = await s.clear(); assert.deepEqual(r.removed.map(x => x.name), ['c.mp4']); assert.deepEqual(r.kept.map(k => k.why).sort(), ['changed', 'differ']); assert.deepEqual(s.left(), ['Goa 2019/b.jpg', 'a.jpg', 'new.jpg', 'notes.txt']);
});
test('a file that changes between the check and the move stays', async t => {
  const s = await setup(t, { 'a.mov': 5000, 'a.heic': 4000 }); await s.run(); let hit = false; const r = await s.clear({ trash: async f => { if (!hit) { hit = true; fs.appendFileSync(path.join(s.from, f.endsWith('mov') ? 'a.heic' : 'a.mov'), 'x'); } return s.trash(f); } });
  assert.equal(r.removed.length, 1); assert.equal(r.kept[0].why, 'changed'); assert.equal(s.left().length, 2);
});
test('it stops at the first file that does not arrive in the Recycle Bin', async t => {
  const s = await setup(t); await s.run(); const r = await s.clear({ trash: async f => fs.rmSync(f) }); assert.equal(r.status, 'nobin'); assert.equal(r.removed.length, 1); assert.equal(s.left().length, 3); assert.equal(sum(s.lib.info(r.removed[0].id).path), s.lib.info(r.removed[0].id).hash, 'its copy is whole');
});
test('a full bin is never made to push out older things', async t => {
  const s = await setup(t); await s.run(); s.bin.cap = 11500; const r = await s.clear(); assert.deepEqual(r.removed.map(x => x.name), ['a.jpg', 'b.jpg']); assert.ok(r.full); assert.equal(r.kept[0].why, 'full'); s.binned.clear(); const again = await s.clear(); assert.deepEqual(again.removed.map(x => x.name), ['c.mp4']);
});
test('a file in use stays, and stopping leaves everything else alone', async t => {
  const s = await setup(t); await s.run(); let n = 0; const r = await s.clear({ trash: async f => { if (!n++) throw new Error('in use'); return s.trash(f); } }); assert.equal(r.kept[0].why, 'busy'); assert.equal(r.removed.length, 2);
  const q = await setup(t); await q.run(); const c = new AbortController(), x = await q.clear({ signal: c.signal, trash: async f => { await q.trash(f); c.abort(); } }); assert.equal(x.status, 'stopped'); assert.equal(x.removed.length, 1); assert.equal(q.left().length, 3);
});
test('a link to the very file Dumpy keeps is not an original', async t => {
  const s = await setup(t, { 'a.jpg': 5000 }); await s.run(); const f = path.join(s.from, 'a.jpg'), st = fs.statSync(f); fs.rmSync(f); fs.linkSync(s.copy('a.jpg'), f); fs.utimesSync(f, st.atime, st.mtime); const r = await s.clear(); assert.equal(r.removed.length, 0); assert.ok(['same', 'changed'].includes(r.kept[0].why)); assert.ok(fs.existsSync(s.copy('a.jpg')));
});
test('importing again copies only what is new, also after the folder was moved or files renamed', async t => {
  const s = await setup(t); await s.run(); put(path.join(s.from, 'Goa 2019/new.jpg'), 6000); let l = await s.look(); assert.equal(s.phone.fresh(s.key).length, 1); assert.deepEqual(l.same, {}); assert.equal((await s.run()).copied, 1);
  const to = path.join(s.dir, 'Trips'), key = 'folder:' + to.toLowerCase(); fs.renameSync(s.from, to); fs.renameSync(path.join(to, 'a.jpg'), path.join(to, 'first day.jpg')); put(path.join(to, 'z.jpg'), 5000); s.lib.savePhone(key, { name: 'Trips', os: 'folder' }); const a = new FolderAdapter(to); await s.phone.scan(key, a); assert.deepEqual(await s.phone.owned(key, a), { 1: { photos: 3, videos: 1, bytes: 26000 } });
  let pulled = []; const pull = a.pull.bind(a); a.pull = (p, ...x) => { pulled.push(p.name); return pull(p, ...x); }; const r = await s.phone.import(key, a, s.phone.fresh(key), { loose: true }); assert.equal(r.copied, 1); assert.equal(r.duplicates, 4); assert.deepEqual(pulled, ['z.jpg'], 'the others were not even copied for a moment');
});
test('folder names stay as tags after the folder is gone, and one photo can have several', async t => {
  const s = await setup(t); fs.mkdirSync(path.join(s.from, 'Asha wedding')); fs.copyFileSync(path.join(s.from, 'Goa 2019/b.jpg'), path.join(s.from, 'Asha wedding/copy.jpg')); await s.run(); await s.clear(); fs.rmSync(s.from, { recursive: true }); const tag = n => s.lib.timeline().find(r => r[7] === n)[18].split('\n').sort();
  assert.deepEqual(tag('c.mp4'), ['Best', 'Family', 'Goa 2019']); const both = s.lib.timeline().find(r => /^(b|copy)\.jpg$/.test(r[7]))[18].split('\n').sort(); assert.deepEqual(both, ['Asha wedding', 'Family', 'Goa 2019']); assert.deepEqual(tag('a.jpg'), ['Family']);
});
test('a date may be only a year, or a year and a month, and can be undone', async t => {
  const s = await setup(t); await s.run(); const id = s.lib.db.get("SELECT id FROM media WHERE name='a.jpg'").id, row = () => s.lib.timeline().find(r => r[0] === id), before = row();
  const was = s.lib.setDate([id], '2019'); assert.equal(row()[1], '2019-01-01T00:00:00'); assert.equal(row()[19], 2); assert.ok(!row()[14]); s.lib.setDate([id], '2019-05'); assert.equal(row()[1], '2019-05-01T00:00:00'); assert.equal(row()[19], 1); s.lib.setDate([id], '1974'); assert.equal(row()[1].slice(0, 4), '1974'); for (const d of ['2019-13', '2999', '19', '2019-02-30', '2019-']) assert.throws(() => s.lib.setDate([id], d), /future/, d);
  s.lib.undoDate(was); assert.deepEqual(row(), before);
});
test('cloud folders are recognised, and the bin says where a file came from', () => {
  for (const [p, c] of [['C:\\Users\\a\\OneDrive\\Pictures', 'OneDrive'], ['D:\\OneDrive - Work\\x', 'OneDrive'], ['C:\\Users\\a\\Dropbox', 'Dropbox'], ['G:\\My Drive\\x', 'Google Drive'], ['C:\\iCloudDrive', 'iCloud'], ['D:\\Photos\\Goa', null], ['D:\\Megan', null]]) assert.equal(cloudOf(p, {}), c, p); assert.equal(cloudOf('E:\\Mine\\Pictures', { OneDrive: 'E:\\Mine' }), 'OneDrive'); assert.equal(cloudOf('E:\\Mine2', { OneDrive: 'E:\\Mine' }), null);
  const n = 'D:\\a\\ä.jpg\0', b = Buffer.alloc(28 + n.length * 2); b.writeBigInt64LE(2n, 0); b.writeBigInt64LE(777n, 8); b.writeUInt32LE(n.length, 24); b.write(n, 28, 'utf16le'); assert.deepEqual(readEntry(b), { size: 777, from: 'D:\\a\\ä.jpg' }); assert.equal(readEntry(Buffer.alloc(3)), null);
});
test('a copy that was just checked is not read again, and the originals of an earlier import can still go', async t => {
  const s = await setup(t); await s.run(); let asked = 0; const h = s.lib.prove.bind(s.lib); s.lib.prove = (...a) => { asked++; return h(...a); }; s.phone.scans.clear();
  await s.phone.scan(s.key, new FolderAdapter(s.from)); const seen = [], r = await s.clear({ emit: (_t, d) => seen.push(d) }); assert.equal(r.removed.length, 3); assert.equal(asked, 0); assert.equal(seen.at(-1).bytes, seen.at(-1).all); assert.equal(seen.at(-1).done, 3); assert.deepEqual(s.left(), ['notes.txt']);
});
