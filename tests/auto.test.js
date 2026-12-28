const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { Auto } = require('../src/main/auto'), { Library } = require('../src/main/engine/library');
const base = process.env.PV_TEST_DIR || os.tmpdir(), start = new Date(2026, 11, 24, 10).getTime(), MIN = 6e4;
async function setup(t, plan, key = 'wifi:a') {
  const dir = fs.mkdtempSync(path.join(base, 'pva-')), lib = new Library(dir); t.after(async () => { await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const s = { t: start, runs: [], result: { status: 'done', copied: 1, failed: [] }, phones: [{ key, name: 'P', os: 'android', ready: true, mark: key.startsWith('wifi') ? '1' : undefined, charging: false }], busy: false, lib };
  s.auto = new Auto({ lib: () => lib, phones: () => s.phones, busy: () => s.busy, now: () => s.t, run: async k => { s.runs.push(k); return typeof s.result === 'function' ? s.result(k) : s.result; } });
  lib.savePhone(key, { plan }); s.after = async min => { s.t += min * MIN; await s.auto.tick(); return s.runs.length; }; return s;
}
test('new photos: at once the first time, then only when something changed, after a pause', async t => {
  const s = await setup(t, { mode: 'new' }); assert.equal(await s.after(0), 1); assert.equal(await s.after(60), 1); s.phones[0].mark = '2'; assert.equal(await s.after(0), 1, 'burst still going'); assert.equal(await s.after(1), 2); assert.equal(await s.after(5), 2); s.phones[0].mark = '3'; await s.after(0); assert.equal(s.auto.rest(), 5 * MIN, 'wakes up exactly when the pause is over'); assert.equal(await s.after(4), 2, 'not more often than every ten minutes'); assert.equal(await s.after(1), 3);
  assert.equal(await s.after(25 * 60), 4, 'a full look once a day even without a hint');
});
test('no plan means nothing happens until it is asked for', async t => { const s = await setup(t, null); assert.equal(await s.after(9999), 0); await s.auto.force('wifi:a'); assert.equal(s.runs.length, 1); });
test('a failure is not a backup, and is tried again more and more slowly', async t => {
  const s = await setup(t, { mode: 'daily', time: '09:00' }); for (const bad of [{ status: 'interrupted', error: 'DEVICE_GONE', failed: [] }]) { s.result = bad; assert.equal(await s.after(0), 1); assert.equal(s.lib.phone('wifi:a').last_ok, null); assert.equal(await s.after(4), 1); assert.equal(await s.after(1), 2); assert.equal(await s.after(14), 2); }
  s.phones[0].ready = false; await s.after(0); s.phones[0].ready = true; assert.equal(await s.after(0), 3, 'at once when the phone is back');
  for (const half of [{ status: 'done', copied: 5, failed: [{}] }, { status: 'done', copied: 5, failed: [], partialScan: true }, { status: 'done', copied: 5, failed: [], failedFolders: 1 }]) { s.result = half; await s.after(120); assert.equal(s.lib.phone('wifi:a').last_ok, null); assert.ok(s.lib.phone('wifi:a').error); }
  s.result = { status: 'done', copied: 5, failed: [] }; await s.after(120); assert.equal(s.lib.phone('wifi:a').last_ok, s.t); assert.equal(s.lib.phone('wifi:a').error, null); const n = s.runs.length; assert.equal(await s.after(60), n);
});
test('stopping a backup is respected for an hour', async t => { const s = await setup(t, { mode: 'new' }); s.result = { status: 'paused', failed: [] }; assert.equal(await s.after(0), 1); assert.equal(await s.after(59), 1); assert.equal(await s.after(1), 2); });
test('waits for other work, and for the charger', async t => { const s = await setup(t, { mode: 'new', charging: true }); assert.equal(await s.after(0), 0); assert.equal(s.auto.list()[0].hold, 'charger'); s.phones[0].charging = true; s.busy = true; assert.equal(await s.after(1), 0); s.busy = false; assert.equal(await s.after(1), 1); });
test('a cable phone is looked at once each time it is plugged in', async t => { const s = await setup(t, { mode: 'new' }, 'SERIAL'); assert.equal(await s.after(0), 1); assert.equal(await s.after(90), 1); s.phones[0].ready = false; await s.after(1); s.phones[0].ready = true; assert.equal(await s.after(1), 2); });
test('two phones take turns, longest waiting first', async t => { const s = await setup(t, { mode: 'new' }); s.lib.savePhone('wifi:b', { plan: { mode: 'new' } }); s.lib.savePhone('wifi:a', { last_ok: start - 30 * 36e5 }); s.phones.push({ ...s.phones[0], key: 'wifi:b' }); await s.after(0); assert.deepEqual(s.runs, ['wifi:b', 'wifi:a']); });
test('a phone that names its new photos is served within seconds', async t => { const s = await setup(t, { mode: 'new' }); s.phones[0].live = true; assert.equal(await s.after(0), 1); await s.after(1); s.phones[0].mark = '2'; assert.equal(await s.after(0), 1); assert.equal(s.auto.rest(), 1500); assert.equal(await s.after(.03), 2); s.phones[0].mark = '3'; await s.after(0); assert.equal(await s.after(.03), 3); });
