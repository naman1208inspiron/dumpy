const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), sharp = require('sharp');
const { Library } = require('../src/main/engine/library'), { PhoneEngine } = require('../src/main/engine/phone'), { FolderAdapter } = require('../src/main/devices/folder'), { studio } = require('../src/main/create');
let shade = 0; const jpg = async (f, exif, when) => { fs.mkdirSync(path.dirname(f), { recursive: true }); let s = sharp({ create: { width: 80, height: 60, channels: 3, background: { r: shade += 9, g: 90, b: 40 } } }).jpeg(); if (exif) s = s.withExif({ IFD0: { Make: 'Cam' }, IFD2: { DateTimeOriginal: exif } }); await s.toFile(f); if (when) fs.utimesSync(f, new Date(when), new Date(when)); };
async function setup(t) {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvf-')), from = path.join(dir, 'Holidays'), lib = new Library(path.join(dir, 'lib')), eng = new PhoneEngine(lib), key = 'folder:' + from.toLowerCase(); t.after(async () => { await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  await jpg(path.join(from, 'a.jpg'), '2019:05:06 07:08:09', '2024-02-02T10:00:00'); await jpg(path.join(from, 'Goa', 'IMG_20210304_101112.jpg'), null, '2024-02-02T10:00:00'); await jpg(path.join(from, 'Goa', 'beach.jpg'), null, '2024-02-02T10:00:00'); await jpg(path.join(from, 'old.jpg'), null, '2023-01-01T10:00:00');
  lib.savePhone(key, { name: 'Holidays' }); const run = async (a = new FolderAdapter(from)) => { const s = await eng.scan(key, a); return eng.import(key, a, s.items.filter(i => i.state === 'new').map(i => i.id), { loose: true }); };
  return { dir, from, lib, eng, key, run, row: n => lib.timeline().find(r => r[7] === n) };
}
test('photos with a date join the timeline, the others are kept apart with their folder', async t => {
  const { from, lib, eng, key, run, row } = await setup(t), before = fs.readdirSync(from, { recursive: true }).length, r = await run(); assert.equal(r.copied, 4); assert.equal(lib.undatedIn(r.session), 2);
  assert.equal(row('a.jpg')[1], '2019-05-06T07:08:09'); assert.ok(!row('a.jpg')[14]); assert.equal(row('IMG_20210304_101112.jpg')[1], '2021-03-04T10:11:12');
  assert.deepEqual(row('beach.jpg').slice(14, 16), [1, 'Holidays / Goa']); assert.deepEqual(row('old.jpg').slice(14, 16), [1, 'Holidays']); assert.match(lib.info(row('old.jpg')[0]).rel_path, /^me[\\/]No date[\\/]old\.jpg$/);
  assert.equal(fs.readdirSync(from, { recursive: true }).length, before, 'the folder is only read'); assert.equal((await run()).copied, 0, 'a second time adds nothing');
  await lib.whenIdle(); const f = studio({ lib: () => lib, folder: () => from, serve: null, show() {}, awake() {} }), u = `http://x/phone/list?from=0&to=${Date.now() + 9e11}`; assert.equal((await (await f(new Request(u), new URL(u))).json()).length, 2, 'recaps go by date, so only dated photos');
  // The same photo coming from a phone brings a date that can be trusted.
  const ph = path.join(path.dirname(from), 'phone'); fs.mkdirSync(ph); fs.copyFileSync(path.join(from, 'old.jpg'), path.join(ph, 'old.jpg')); fs.utimesSync(path.join(ph, 'old.jpg'), new Date('2022-08-09T10:00:00'), new Date('2022-08-09T10:00:00')); const a = new FolderAdapter(ph), s = await eng.scan('d', a); assert.equal((await eng.import('d', a, s.items.map(i => i.id))).duplicates, 1); assert.equal(row('old.jpg')[1], '2022-08-09T10:00:00'); assert.ok(!row('old.jpg')[14]); assert.ok(key);
});
test('a date can be given later, by hand or from the file', async t => {
  const { lib, run, row } = await setup(t); await run(); const b = row('beach.jpg')[0], o = row('old.jpg')[0]; assert.throws(() => lib.setDate([b], '2999-01-01'), /future/); assert.throws(() => lib.setDate([b], 'x'));
  lib.setDate([b], '2020-07-08'); assert.equal(row('beach.jpg')[1], '2020-07-08T12:00:00'); assert.ok(!row('beach.jpg')[14]); assert.equal(row('old.jpg')[14], 1, 'only the chosen ones change'); lib.setDate([o], null); assert.equal(row('old.jpg')[1], '2023-01-01T10:00:00'); assert.ok(!row('old.jpg')[14]);
});
test('a rebuilt index keeps undated photos apart, and folders to skip are skipped', async t => {
  const { lib, from, run, row } = await setup(t), r = await run(new FolderAdapter(from, { skip: (_p, n) => n === 'Goa' })); assert.equal(r.copied, 2); await lib.whenIdle(); lib.db.run('DELETE FROM phone_items'); lib.db.run('DELETE FROM media'); await lib.rescan(); assert.deepEqual(row('old.jpg').slice(14, 16), [1, 'Library folder']); assert.ok(!row('a.jpg')[14]);
});
test('the packed phone app can open every file it asks for', { skip: !fs.existsSync(path.join(__dirname, '../phone-app/build/Dumpy-Phone.apk')) }, async () => {
  const { names, inside } = await import('../phone-app/inside.mjs'), apk = path.join(__dirname, '../phone-app/build/Dumpy-Phone.apk'), all = new Set(names(apk)); inside(apk, ['assets/ui/index.html', 'assets/web/index.html']);
  for (const [dir, html] of [['ui', 'ui/index.html'], ['web', 'web/index.html']]) for (const [, f] of fs.readFileSync(path.join(__dirname, '../phone-app/build/assets', html), 'utf8').matchAll(/(?:src|href)="(?:\.\/)?([^"#]+)"/g)) assert.ok(all.has(`assets/${dir}/${f}`), f);
});
