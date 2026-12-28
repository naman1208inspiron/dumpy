const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), zlib = require('node:zlib');
const sharp = require('sharp'), { Library } = require('../src/main/engine/library'), { PhoneEngine } = require('../src/main/engine/phone'), { SnapAdapter, partsOf, readList } = require('../src/main/devices/snap'), { listZip, openZip } = require('../src/main/devices/zip'), { fmt } = require('../src/main/engine/dates');
const sum = b => crypto.createHash('sha256').update(b).digest('hex');
// Writes a ZIP the way Snapchat's look: a time without a zone, some files stored, some deflated.
function zip(file, list, { zip64 = false } = {}) {
  const out = [], dir = []; let at = 0; const push = b => { out.push(b); at += b.length; };
  for (const { name, data, wall = Date.UTC(2024, 0, 1), store, spoil } of list) {
    const n = Buffer.from(name), d = new Date(wall), t = d.getUTCHours() << 11 | d.getUTCMinutes() << 5 | d.getUTCSeconds() >> 1, day = d.getUTCFullYear() - 1980 << 9 | d.getUTCMonth() + 1 << 5 | d.getUTCDate(), body = store ? Buffer.from(data) : zlib.deflateRawSync(data), crc = zlib.crc32(data), pos = at;
    if (spoil) body[body.length >> 1] ^= 0xff;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt16LE(store ? 0 : 8, 8); h.writeUInt16LE(t, 10); h.writeUInt16LE(day, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26); push(h); push(n); push(body);
    const x = zip64 ? Buffer.alloc(28) : Buffer.alloc(0); if (zip64) { x.writeUInt16LE(1); x.writeUInt16LE(24, 2); x.writeBigUInt64LE(BigInt(data.length), 4); x.writeBigUInt64LE(BigInt(body.length), 12); x.writeBigUInt64LE(BigInt(pos), 20); }
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 6); c.writeUInt16LE(store ? 0 : 8, 10); c.writeUInt16LE(t, 12); c.writeUInt16LE(day, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(zip64 ? 0xffffffff : body.length, 20); c.writeUInt32LE(zip64 ? 0xffffffff : data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt16LE(x.length, 30); c.writeUInt32LE(zip64 ? 0xffffffff : pos, 42); dir.push(c, n, x);
  }
  const cd = Buffer.concat(dir), start = at; push(cd);
  if (zip64) { const z = Buffer.alloc(56), l = Buffer.alloc(20), zpos = at; z.writeUInt32LE(0x06064b50); z.writeBigUInt64LE(44n, 4); z.writeBigUInt64LE(BigInt(list.length), 24); z.writeBigUInt64LE(BigInt(list.length), 32); z.writeBigUInt64LE(BigInt(cd.length), 40); z.writeBigUInt64LE(BigInt(start), 48); push(z); l.writeUInt32LE(0x07064b50); l.writeBigUInt64LE(BigInt(zpos), 8); l.writeUInt32LE(1, 16); push(l); }
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(zip64 ? 0xffff : list.length, 8); e.writeUInt16LE(zip64 ? 0xffff : list.length, 10); e.writeUInt32LE(zip64 ? 0xffffffff : cd.length, 12); e.writeUInt32LE(zip64 ? 0xffffffff : start, 16); push(e); fs.writeFileSync(file, Buffer.concat(out)); return file;
}
const uid = () => crypto.randomUUID().toUpperCase(), photo = (r, g, b) => sharp({ create: { width: 90, height: 160, channels: 3, background: { r, g, b } } }).jpeg().toBuffer(), movie = () => Buffer.concat([Buffer.from([0, 0, 0, 16]), Buffer.from('ftypisom'), Buffer.alloc(4), crypto.randomBytes(3000)]);
const row = (utc, type, loc = '0.0, 0.0') => ({ Date: new Date(utc).toISOString().slice(0, 19).replace('T', ' ') + ' UTC', 'Media Type': type, Location: 'Latitude, Longitude: ' + loc, 'Download Link': '', 'Media Download Url': '' });
const json = rows => ({ name: 'json/memories_history.json', data: Buffer.from(JSON.stringify({ 'Saved Media': rows })) }), named = (utc, tail, id = uid()) => `memories/${new Date(utc).toISOString().slice(0, 10)}_${id}-${tail}`;
function setup(t) {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvs-')), lib = new Library(path.join(dir, 'lib')), phone = new PhoneEngine(lib), key = 'folder:snapchat:1'; t.after(async () => { await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); }); lib.savePhone(key, { name: 'Snapchat', os: 'folder' });
  const run = async (files, o = {}) => { const a = new SnapAdapter({ files, ...o }); await phone.scan(key, a); return { a, rep: a.report, r: await phone.import(key, a, phone.fresh(key), { loose: true }) }; };
  return { dir, lib, phone, key, run, rows: () => lib.db.all('SELECT * FROM media ORDER BY taken_at,id'), file: m => fs.readFileSync(lib.abs(m.rel_path)) };
}
test('dates, times and places come from the list, although the ZIP clock is hours off and changes with summer time', async t => {
  const s = setup(t), H = 36e5, items = []; const add = async (utc, type, loc, shift) => items.push({ utc, type, loc, shift, data: type === 'Image' ? await photo(items.length * 9, 50, 90) : movie() });
  for (let i = 0; i < 12; i++) await add(Date.UTC(2023, 0, 3 + i, 23, 10 + i, 2 * i), i % 3 ? 'Image' : 'Video', `${10 + i}.5, -${20 + i}.25`, H);
  for (let i = 0; i < 12; i++) await add(Date.UTC(2023, 6, 3 + i, 4, 10 + i, 2 * i), 'Image', '0.0, 0.0', 2 * H);
  const f = zip(path.join(s.dir, 'mydata~1.zip'), [json(items.map(i => row(i.utc, i.type, i.loc)).reverse()), ...items.map(i => ({ name: named(i.utc, i.type === 'Image' ? 'main.jpg' : 'main.mp4'), data: i.data, wall: i.utc + i.shift }))]);
  const { rep, r } = await s.run([f]); assert.equal(r.copied, 24); assert.equal(r.failed.length, 0); assert.equal(rep.gone, 0); const all = s.rows();
  for (const i of items) { const m = all.find(x => x.hash === sum(i.data)); assert.equal(m.taken_at, fmt(new Date(i.utc))); assert.equal(m.date_source, 'camera'); assert.equal(sum(s.file(m)), sum(i.data), 'same bytes'); const [a, b] = i.loc.split(', ').map(Number); assert.equal(m.lat, a || null); assert.equal(m.lon, b || null); assert.match(m.name, /^Snapchat-\d{4}-\d\d-\d\d-\d{6}\.(jpg|mp4)$/); }
  assert.equal(s.lib.undatedIn(r.session), 0); assert.equal(s.lib.folderNames().get(all[0].id), 'Snapchat', 'findable by typing Snapchat');
});
test('text and stickers are put on photos, whatever kind of picture they are; without them the photo stays as it was', async t => {
  const s = setup(t), utc = Date.UTC(2024, 2, 5, 9, 0, 0), a = await photo(200, 0, 0), b = await photo(0, 200, 0), c = await photo(0, 0, 200), d = await photo(9, 9, 9), ids = [uid(), uid(), uid(), uid(), uid()];
  const band = await sharp({ create: { width: 180, height: 320, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: { create: { width: 180, height: 80, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }, top: 0, left: 0 }]).webp({ lossless: true }).toBuffer(), empty = await sharp({ create: { width: 90, height: 160, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const v = movie(), f = zip(path.join(s.dir, 'x.zip'), [json([0, 60, 120, 180].map(x => row(utc + x * 1e3, 'Image')).concat(row(utc + 24e4, 'Video'))), ...[a, b, c, d].map((data, i) => ({ name: named(utc, 'main.jpg', ids[i]), data, wall: utc + i * 6e4 })), { name: named(utc, 'main.mp4', ids[4]), data: v, wall: utc + 24e4 },
    { name: named(utc, 'overlay.png', ids[0]), data: band }, { name: named(utc, 'overlay.png', ids[1]), data: empty }, { name: named(utc, 'overlay.png', ids[2]), data: Buffer.from('SCOF nothing anyone can read') }, { name: named(utc, 'overlay.png', ids[4]), data: band }]);
  const { a: ad, rep, r } = await s.run([f]); assert.equal(r.copied, 5); assert.deepEqual([rep.photoCaptions, rep.videoCaptions, ad.drawn, ad.undrawn], [3, 1, 1, 1]); const m = s.rows();
  const { data, info } = await sharp(s.file(m[0])).raw().toBuffer({ resolveWithObject: true }), at = (x, y) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)]; assert.deepEqual([info.width, info.height], [90, 160]); assert.ok(at(45, 10).every(x => x > 240), 'text on top'); assert.ok(at(45, 120)[0] > 180 && at(45, 120)[1] < 30, 'photo below');
  assert.equal(m[0].size, s.file(m[0]).length); assert.equal(m[0].hash, sum(s.file(m[0]))); assert.deepEqual(m.slice(1).map(x => x.hash), [b, c, d, v].map(sum));
  assert.equal((await s.run([f])).r.copied, 0, 'nothing is copied twice');
  const p = setup(t); await p.run([f], { captions: false }); assert.equal(p.rows()[0].hash, sum(a));
});
test('a later export only adds what is new, snaps of the same second all stay, and rows without a file are counted', async t => {
  const s = setup(t), t0 = Date.UTC(2024, 5, 1, 10), id = [uid(), uid(), uid(), uid()], d = [movie(), movie(), movie(), await photo(1, 2, 3)], make = (n, k, o) => zip(path.join(s.dir, n), [json([row(t0, 'Video'), row(t0, 'Video'), row(t0, 'Video'), row(t0 + 9e6, 'Image'), row(t0 + 99e6, 'Image')]), ...d.slice(0, k).map((data, i) => ({ name: named(t0, i < 3 ? 'main.mp4' : 'main.jpg', id[i]), data, wall: t0 + (i < 3 ? 0 : 9e6), store: true }))], o);
  const one = await s.run([make('a.zip', 3)]); assert.equal(one.r.copied, 3); assert.equal(one.rep.gone, 2); assert.deepEqual(s.rows().map(x => x.taken_at), Array(3).fill(fmt(new Date(t0)))); assert.equal(new Set(s.rows().map(x => x.rel_path)).size, 3);
  const two = await s.run([make('b.zip', 4, { zip64: true }), path.join(s.dir, 'a.zip')]); assert.equal(two.r.copied, 1); assert.equal(two.rep.files, 4, 'the same memory in two ZIPs counts once'); assert.equal(two.rep.gone, 1); assert.equal(s.rows().length, 4);
});
test('damaged files and half a ZIP are reported and never enter the library', async t => {
  const s = setup(t), t0 = Date.UTC(2024, 5, 1, 10), good = await photo(5, 6, 7), f = zip(path.join(s.dir, 'mydata~7.zip'), [json([row(t0, 'Image'), row(t0 + 6e4, 'Video'), row(t0 + 12e4, 'Video')]), { name: named(t0, 'main.jpg'), data: good, wall: t0 }, { name: named(t0, 'main.mp4'), data: movie(), wall: t0 + 6e4, spoil: true, store: true }, { name: named(t0, 'main.mp4'), data: movie(), wall: t0 + 12e4, spoil: true }]);
  fs.writeFileSync(path.join(s.dir, 'mydata~7-3.zip'), fs.readFileSync(f).subarray(0, 900)); const { files, missing } = partsOf([f]); assert.equal(files.length, 2); assert.deepEqual(missing, ['-2']);
  const { r, rep } = await s.run(files); assert.deepEqual(rep.bad, ['mydata~7-3.zip']); assert.equal(r.copied, 1); assert.equal(r.failed.length, 2); assert.equal(s.rows()[0].hash, sum(good)); assert.equal(s.phone.fresh(s.key).length, 2, 'still waiting to be copied'); assert.deepEqual(fs.readdirSync(s.lib.incoming), []);
});
test('without the list the day in the file name is used, and the web page list works as well', async t => {
  const s = setup(t), t0 = Date.UTC(2022, 3, 9, 10, 20, 30), a = await photo(1, 1, 1), b = await photo(2, 2, 2), n = named(t0, 'main.jpg'), n2 = named(t0, 'main.jpg'); const { rep } = await s.run([zip(path.join(s.dir, 'a.zip'), [{ name: n, data: a, wall: Date.UTC(2026, 1, 1) }])]);
  assert.ok(rep.noList); assert.equal(rep.dayOnly, 1); assert.equal(s.rows()[0].taken_at, '2022-04-09T12:00:00');
  const html = `<table><tr><th>Date</th></tr><tr><td>${row(t0, 'Image').Date}</td><td>Image</td><td>Latitude, Longitude: 15.5, 73.8</td><td>N/A</td></tr></table>`; assert.equal(readList(html, true).length, 1);
  await s.run([zip(path.join(s.dir, 'b.zip'), [{ name: 'html/memories_history.html', data: Buffer.from(html) }, { name: n2, data: b, wall: t0 + 198e5 }])]); const m = s.rows().find(x => x.hash === sum(b)); assert.equal(m.taken_at, fmt(new Date(t0))); assert.equal(m.lat, 15.5);
});
test('an unpacked folder gives the same, and an export with only links is recognised', async t => {
  const s = setup(t), t0 = Date.UTC(2024, 7, 9, 6, 0, 10), d = path.join(s.dir, 'mydata'), f = path.join(d, named(t0, 'main.jpg')), local = new Date(2024, 7, 9, 6, 0, 10); fs.mkdirSync(path.join(d, 'memories'), { recursive: true }); fs.mkdirSync(path.join(d, 'json')); fs.writeFileSync(f, await photo(3, 3, 3)); fs.utimesSync(f, local, local); fs.writeFileSync(path.join(d, 'json/memories_history.json'), json([row(t0, 'Image', '1.5, 2.5')]).data);
  const a = new SnapAdapter({ folder: d }); await s.phone.scan(s.key, a); const r = await s.phone.import(s.key, a, s.phone.fresh(s.key), { loose: true }); assert.equal(r.copied, 1); assert.equal(s.rows()[0].taken_at, fmt(new Date(t0))); assert.equal(s.rows()[0].lat, 1.5);
  const b = new SnapAdapter({ files: [zip(path.join(s.dir, 'l.zip'), [json([{ ...row(t0, 'Image'), 'Media Download Url': 'https://example.test/x' }])])] }); await s.phone.scan(s.key, b); assert.deepEqual([b.report.files, b.report.links, b.report.gone], [0, true, 1]);
});
test('a copy that was damaged on the laptop is replaced from the ZIP', async t => {
  const s = setup(t), t0 = Date.UTC(2024, 1, 1, 8), a = await photo(7, 7, 7), f = zip(path.join(s.dir, 'a.zip'), [json([row(t0, 'Image')]), { name: named(t0, 'main.jpg'), data: a, wall: t0 }]); await s.run([f]); const m = s.rows()[0], at = s.lib.abs(m.rel_path); await s.lib.whenIdle(); fs.writeFileSync(at, 'spoiled');
  assert.equal(await s.lib.healthy(m), false); s.lib.db.run('DELETE FROM phone_items WHERE media_id=?', m.id); await s.run([f]); assert.equal(s.rows().length, 1); assert.equal(sum(fs.readFileSync(at)), sum(a)); assert.equal(await s.lib.healthy(s.rows()[0]), true);
});
