const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { Library } = require('../src/main/engine/library');
const { PhoneEngine } = require('../src/main/engine/phone');

// A pretend phone whose scan hands over files only when told to.
function setup(t) {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvs-')), lib = new Library(path.join(dir, 'lib')), events = [];
  const eng = new PhoneEngine(lib, (type, data) => events.push({ type, data })), body = new Map(), steps = []; let wake = () => {};
  const file = (name, size = 400) => { const b = crypto.randomBytes(size), p = { path: 'DCIM\\' + name, name, size, mtime: '2022-05-06T07:08:09' }; body.set(p.path, b); return p; };
  const adapter = { pulls: [], refuse: new Set(),
    async scan({ onItems, onProgress }) { for (;;) { while (!steps.length) await new Promise(r => { wake = r; }); const s = steps.shift(); if (s === 'end') return { failedFolders: 0 }; if (s instanceof Error) throw s; onItems(s); onProgress({ folder: 'DCIM' }); } },
    async pull(p, dest) { this.pulls.push(p.name); if (this.refuse.delete(p.name)) throw new Error('busy'); const b = body.get(p.path); fs.writeFileSync(dest, b); return { size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') }; } };
  t.after(async () => { await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  return { lib, eng, adapter, events, file, feed: s => { steps.push(s); wake(); } };
}
const until = async f => { for (let i = 0; i < 400; i++) { if (f()) return; await new Promise(r => setTimeout(r, 10)); } assert.fail('timed out'); };

test('copying starts while the scan is still running', async t => {
  const s = setup(t), scan = s.eng.scan('d', s.adapter), imp = s.eng.import('d', s.adapter, [], { stream: true });
  s.feed([s.file('a.jpg'), s.file('b.jpg')]); await until(() => s.lib.timeline().length === 2);
  assert.equal(s.eng.live.get('d').done, false); assert.ok(s.events.some(e => e.type === 'import' && e.data.counting && e.data.eta === null));
  s.feed([s.file('c.jpg')]); s.feed('end'); const [r, items] = await Promise.all([imp, scan]);
  assert.equal(r.status, 'done'); assert.equal(r.copied, 3); assert.equal(items.items.length, 3);
  assert.ok(s.eng.states('d').every(x => x[1] === 'safe'));
  const last = s.events.filter(e => e.type === 'import').at(-1).data; assert.equal(last.total, 1200); assert.equal(last.totalFiles, 3);
});
test('a file refused during the scan is tried again, once', async t => {
  const s = setup(t); s.adapter.refuse.add('a.jpg'); const scan = s.eng.scan('d', s.adapter), imp = s.eng.import('d', s.adapter, [], { stream: true });
  s.feed([s.file('a.jpg'), s.file('b.jpg')]); s.feed('end'); await scan; const r = await imp;
  assert.equal(r.copied, 2); assert.equal(r.failed.length, 0); assert.deepEqual(s.adapter.pulls, ['a.jpg', 'b.jpg', 'a.jpg']);
});
test('pausing ends a copy that is waiting for the scan', async t => {
  const s = setup(t), c = new AbortController(), scan = s.eng.scan('d', s.adapter), imp = s.eng.import('d', s.adapter, [], { stream: true, signal: c.signal });
  s.feed([s.file('a.jpg')]); await until(() => s.lib.timeline().length === 1); c.abort(); assert.equal((await imp).status, 'paused'); s.feed('end'); await scan;
});
test('a scan that breaks off keeps what was copied and says it was partial', async t => {
  const s = setup(t), scan = s.eng.scan('d', s.adapter), bad = assert.rejects(scan, /oops/), imp = s.eng.import('d', s.adapter, [], { stream: true });
  s.feed([s.file('a.jpg')]); s.feed(new Error('oops')); await bad; const r = await imp; assert.equal(r.copied, 1); assert.equal(r.partialScan, true);
});
test('identical files next to each other become one', async t => {
  const s = setup(t), a = s.file('a.jpg'), b = { ...a, path: 'DCIM\\copy.jpg', name: 'copy.jpg' }, pull = s.adapter.pull; s.adapter.pull = function (p, d) { return pull.call(this, a, d); };
  const scan = s.eng.scan('d', s.adapter); s.feed([a, b]); s.feed('end'); const { items } = await scan; const r = await s.eng.import('d', s.adapter, items.map(i => i.id));
  assert.equal(r.copied, 1); assert.equal(r.duplicates, 1); assert.equal(s.lib.timeline().length, 1);
});
test('the last scan is remembered by a new session', async t => {
  const s = setup(t), scan = s.eng.scan('d', s.adapter); s.feed([s.file('a.jpg'), s.file('IMG_1.jpg'), s.file('IMG_1.MOV')]); s.feed('end'); const first = await scan;
  const again = await new PhoneEngine(s.lib).remembered('d'); assert.deepEqual(again.items, first.items); assert.equal(again.at, first.at);
  assert.equal(await new PhoneEngine(s.lib).remembered('other'), null);
});
test('large files are copied first, the largest once the scan is over', async t => {
  const s = setup(t); s.eng.large = { video: 5000, photo: 800, huge: 9000 }; const scan = s.eng.scan('d', s.adapter);
  s.feed([s.file('a.jpg'), s.file('b.jpg'), s.file('big.jpg', 900), s.file('huge.mp4', 9500), s.file('long.mp4', 6000), s.file('short.mp4', 700)]); await until(() => s.eng.live.get('d').files.length === 6);
  const imp = s.eng.import('d', s.adapter, [], { stream: true }); await until(() => s.adapter.pulls.length === 5); assert.deepEqual(s.adapter.pulls, ['big.jpg', 'long.mp4', 'a.jpg', 'b.jpg', 'short.mp4']);
  s.feed([s.file('c.jpg')]); s.feed('end'); await scan; assert.equal((await imp).copied, 7); assert.equal(s.adapter.pulls.length, 7);
  assert.equal(s.events.filter(e => e.type === 'import').at(-1).data.first.total, 3);
});
test('only what the person chose, and the rest once they want it', async t => {
  const s = setup(t); s.lib.savePhone('d', { plan: { mode: 'new', what: 'photos' } }); const scan = s.eng.scan('d', s.adapter);
  s.feed([s.file('a.jpg'), s.file('film.mp4', 900), s.file('live.heic'), s.file('live.mov'), s.file('b.jpg')]); s.feed('end'); await scan; await s.eng.import('d', s.adapter, [], { stream: true });
  assert.ok(!s.adapter.pulls.includes('film.mp4')); assert.equal((await s.eng.import('d', s.adapter, s.eng.fresh('d'), {})).failed.length, 0); assert.deepEqual([...new Set(s.adapter.pulls)].sort(), ['a.jpg', 'b.jpg', 'live.heic', 'live.mov'], 'a Live Photo is a photo, motion included');
  assert.equal(s.eng.fresh('d').length, 0); s.lib.savePhone('d', { plan: { mode: 'new', what: 'all' } }); assert.equal((await s.eng.import('d', s.adapter, s.eng.fresh('d'), {})).copied, 1); assert.equal(s.adapter.pulls.at(-1), 'film.mp4');
});
test('the choices: photos, videos, and videos only when big', () => {
  const { wants, whatOf, wider } = require('../src/main/engine/schedule'), row = w => [wants(w, 'photo', 5), wants(w, 'video', 5), wants(w, 'video', 100e6)].map(Number).join('');
  assert.deepEqual(['all', 'photos-big', 'photos', 'videos', 'big'].map(row), ['111', '101', '100', '011', '001']); assert.equal(whatOf(null), 'all'); assert.equal(whatOf({ only: 'big' }), 'photos-big', 'the older setting never leaves out photos'); assert.equal(whatOf({ what: 'nonsense' }), 'all');
  assert.ok(wider('photos', 'big')); assert.ok(wider('big', 'all')); assert.ok(!wider('all', 'photos')); assert.ok(!wider('videos', 'big'));
});
