const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { Library } = require('../src/main/engine/library');

test('hidden photos, photos from a folder and places', async t => {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvh-')), lib = new Library(path.join(dir, 'lib')), db = lib.db;
  t.after(async () => { await lib.whenIdle(); await lib.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const put = (id, at, source, lat, live) => db.run("INSERT INTO media(id,profile_id,rel_path,name,kind,size,hash,taken_at,date_source,lat,lon,imported_at,thumb,live_of) VALUES(?,1,?,?,'photo',5,?,?,?,?,?,'x',1,?)", id, `r${id}`, `n${id}.jpg`, `h${id}`, at, source, lat, lat, live ?? null);
  put(1, '2026-01-05T10:00:00', 'camera', 28.6); put(2, '2026-02-05T10:00:00', 'camera', 19.1); put(3, '2025-02-05T10:00:00', 'camera', 12.9); put(4, '2026-03-01T10:00:00', 'guess', null); put(5, '2026-02-05T10:00:00', 'camera', null, 2);
  const from = (device, id) => db.run("INSERT INTO phone_items(profile_id,device,path,size,mtime,media_id) VALUES(1,?,?,5,'',?)", device, `C:\\Trips\\n${id}.jpg`, id);
  from('folder:c:\\trips', 1); from('folder:c:\\trips', 2); from('wifi:abc', 2); from('wifi:abc', 3); from('folder:c:\\trips', 4);
  lib.hide([2], true); const rows = new Map(lib.timeline().map(r => [r[0], r]));
  assert.equal(rows.get(1)[17], 1, 'only ever in a folder'); assert.equal(rows.get(2)[17], 0, 'also on a phone'); assert.equal(rows.get(2)[16], 1); assert.equal(rows.get(3)[17] || 0, 0); assert.equal(rows.get(4)[14], 1); assert.equal(rows.get(4)[17], 1);
  assert.equal(db.get('SELECT hidden h FROM media WHERE id=5').h, 1, 'the moving part of a live photo goes along');
  assert.deepEqual(lib.spots(2026).map(x => x[0]), [1]); lib.hide([2], false); assert.deepEqual(lib.spots(2026).map(x => x[0]), [1, 2]);
});
