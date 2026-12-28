const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { give, qr, homes } = require('../src/main/give');
const get = (url, headers = {}, method = 'GET') => new Promise((ok, no) => http.request(url, { headers, method }, r => { const l = []; r.on('data', b => l.push(b)); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(l) })); }).on('error', no).end());
test('a phone opens the page, downloads the app whole or in pieces, and nothing else', async t => {
  const dir = fs.mkdtempSync(path.join(process.env.PV_TEST_DIR || os.tmpdir(), 'pvg-')), file = path.join(dir, 'a.apk'), data = Buffer.from(Array.from({ length: 300000 }, (_, i) => i * 7 % 251)); fs.writeFileSync(file, data); const seen = [];
  const g = await give({ file, name: 'Dumpy', address: '127.0.0.1', port: 0, news: m => seen.push(m.step) }); t.after(() => { g.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  const p = await get(g.url + '/'); assert.equal(p.status, 200); assert.match(String(p.body), /href="\/Dumpy\.apk"/); const a = await get(g.url + '/Dumpy.apk'); assert.equal(a.headers['content-type'], 'application/vnd.android.package-archive'); assert.equal(+a.headers['content-length'], data.length); assert.deepEqual(a.body, data);
  const b = await get(g.url + '/Dumpy.apk', { range: 'bytes=299000-' }); assert.equal(b.status, 206); assert.deepEqual(b.body, data.subarray(299000)); assert.equal((await get(g.url + '/Dumpy.apk', {}, 'HEAD')).body.length, 0);
  assert.equal((await get(g.url + '/../package.json')).status, 404); assert.equal((await get(g.url + '/Dumpy.apk', {}, 'POST')).status, 405); assert.deepEqual([...new Set(seen)], ['open', 'part', 'sent']); assert.equal(g.code.length, 29);
  g.stop(); await assert.rejects(get(g.url + '/'));
});
test('the Wi-Fi address comes first, virtual networks never', () => {
  const v4 = address => [{ family: 'IPv4', internal: false, address }]; assert.deepEqual(homes({ Ethernet: v4('10.0.0.3'), 'vEthernet (WSL)': v4('172.20.0.1'), 'Wi-Fi': v4('192.168.1.4'), Tunnel: v4('100.64.0.2') }), ['192.168.1.4', '10.0.0.3']); assert.throws(() => qr('x'.repeat(43)));
});
