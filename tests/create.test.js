const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), sharp = require('sharp');
const { studio, page, WORDS, PATCH, WEB, brand } = require('../src/main/create'), { Library } = require('../src/main/engine/library'), { PhoneEngine } = require('../src/main/engine/phone'), { FolderAdapter } = require('../src/main/devices/folder');
test('the shared editor still has everything this app changes in it', () => {
  const raw = brand(fs.readFileSync(path.join(WEB, 'js', 'app.js'), 'utf8')); for (const [a] of [...WORDS, ...PATCH]) assert.ok(raw.includes(a), a);
  const app = page('js/app.js'), html = page('index.html'); assert.ok(!/\bStrewn\b/.test(app)); assert.ok(html.includes('host.js') && html.includes('host.css') && html.includes('choice.js') && html.includes("media-src 'self'")); assert.ok(html.indexOf('host.js') < html.indexOf('js/app.js'));
  const calls = new Set([...fs.readFileSync(path.join(WEB, 'js', 'source.js'), 'utf8').matchAll(/bridge\.(\w+)|call\('(\w+)'/g)].map(m => m[1] || m[2])), host = fs.readFileSync(path.join(__dirname, '../src/create/host.js'), 'utf8'); for (const c of calls) assert.match(host, new RegExp(`\\b${c}[:(]`), 'host.js lacks ' + c);
});
test('choosing only photos counts again on the page that asks when, and the ring shows while photos are looked through', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '../src/create', f), 'utf8'); assert.match(read('choice.js'), /window\.recount\(\)/); assert.match(page('js/app.js'), /window\.recount = /); assert.match(read('phone.css'), /\.working #scene\{display:block\}/);
});
test('list, pictures and saving', async t => {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvc-')), cam = path.join(dir, 'phone', 'DCIM', 'Camera'), own = path.join(dir, 'phone', 'Pictures', 'Dumpy'); for (const d of [cam, own]) fs.mkdirSync(d, { recursive: true });
  const lib = new Library(path.join(dir, 'lib')), eng = new PhoneEngine(lib), a = new FolderAdapter(path.join(dir, 'phone')); t.after(async () => { await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const jpg = (f, c) => sharp({ create: { width: 800, height: 600, channels: 3, background: c } }).jpeg().toFile(f); await jpg(path.join(cam, 'IMG_20261201_101010.jpg'), 'red'); await jpg(path.join(own, 'Dumpy_2026-12-02_101010.jpg'), 'blue');
  await eng.import('d', a, (await eng.scan('d', a)).items.map(i => i.id)); await lib.whenIdle(); let shown = 0; const out = path.join(dir, 'out'), f = studio({ lib: () => lib, folder: () => out, serve: async p => new Response(fs.readFileSync(p)), show: () => shown++, awake() {} });
  const go = (u, o) => f(new Request('http://x/' + u, o), new URL('http://x/' + u)), post = async (u, body = '') => { const r = await go(u, { method: 'POST', body }); return [r.status, await r.text()]; }, list = async () => (await go(`phone/list?from=0&to=${Date.now() + 9e11}`)).json();
  const l = await list(); assert.equal(l.length, 1, 'finished dumps are not used again'); assert.equal(new Date(l[0][1]).getHours(), 10); assert.match(l[0][4], /DCIM/); assert.equal((await sharp(Buffer.from(await (await go(`phone/photo?id=${l[0][0]}&s=320`)).arrayBuffer())).metadata()).width, 320);
  const big = Buffer.alloc(900000, 7); const [, id] = await post('phone/begin?name=Dumpy_a.jpg&type=image/jpeg'); for (let i = 0; i < big.length; i += 786432) await post('phone/add?file=' + id, big.subarray(i, i + 786432).toString('base64')); const [ok, done] = await post('phone/finish?file=' + id); assert.equal(ok, 200); assert.deepEqual(fs.readFileSync(path.join(out, 'Dumpy_a.jpg')), big); await post('phone/share', JSON.stringify([done])); assert.equal(shown, 1);
  assert.equal((await post('phone/begin?name=..%2Fx.jpg&type=image/jpeg'))[0], 500); assert.equal((await post('phone/begin?name=a.exe&type=image/jpeg'))[0], 500); assert.equal((await go('..%2F..%2Fpackage.json')).status, 404); assert.equal((await go('sw.js')).status, 404);
  assert.equal(await (await go('phone/room')).text(), '9999');
  await go('index.html?who=99'); assert.equal((await list()).length, 0, 'only the chosen people'); await go('index.html?who='); assert.equal((await list()).length, 1);
});
