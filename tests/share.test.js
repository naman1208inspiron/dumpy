const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { sharing } = require('../src/main/share');
const EXE = path.join(__dirname, '..', 'helper', 'bin', 'Share.exe');
test('files go to Telegram and to the clipboard with their real names, and nothing outside the library can be asked for', async () => {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'share ')), made = path.join(dir, 'made'); fs.mkdirSync(made); const rows = { 1: { id: 1, name: 'a b é.jpg', rel_path: 'a b é.jpg' }, 2: { id: 2, name: 'x.HEIC', rel_path: 'x.HEIC' }, 3: { id: 3, name: 'gone.jpg', rel_path: 'gone.jpg' } };
  for (const f of ['a b é.jpg', 'x.HEIC']) fs.writeFileSync(path.join(dir, f), 'x'); fs.writeFileSync(path.join(made, 'post.jpg'), 'x'); const opened = [], temp = path.join(dir, 'temp');
  const lib = { info: i => rows[i], abs: r => path.join(dir, r), previewPath: i => path.join(dir, i + '.preview.jpg'), heicToJpeg: async (_f, to) => fs.writeFileSync(to, 'jpeg') }, s = sharing({ exe: EXE, lib: () => lib, made: () => made, open: u => opened.push(u), show: () => {}, temp, dry: true });
  assert.deepEqual((await s.files({ ids: [1, 2, 3, 99] })).map(f => path.basename(f)), ['a b é.jpg', 'x.jpg']); assert.equal(fs.readFileSync(path.join(temp, '2', 'x.jpg'), 'utf8'), 'jpeg');
  await assert.rejects(s.files({ ids: [3] }), /no longer/); await assert.rejects(s.files({ made: ['../a b é.jpg'] }), /Bad request/); assert.equal((await s.files({ made: ['post.jpg'] })).length, 1);
  const has = await s.apps(), t = await s.send({ ids: [1, 2] }, 'telegram'); if (has.telegram) { assert.equal(t.next, 'open'); assert.ok(t.did.includes(`-sendpath "${path.join(dir, 'a b é.jpg')}" "${path.join(temp, '2', 'x.jpg')}"`), t.did); } else assert.equal(t.next, 'paste');
  const w = await s.send({ ids: [1] }, 'whatsapp'); assert.equal(w.next, 'paste'); assert.equal(w.did, 'clip 1'); assert.equal(w.url, has.whatsapp ? 'whatsapp://' : 'https://web.whatsapp.com/'); assert.equal((await s.send({ ids: [1, 2] }, 'copy')).did, 'clip 2'); assert.deepEqual(opened, []);
  await s.clear(); assert.ok(!fs.existsSync(temp)); fs.rmSync(dir, { recursive: true });
});
