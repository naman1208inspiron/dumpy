// Hands the phone app to a phone over the home network: the laptop shows a code, the phone's camera opens a small page
// from here and downloads the app. Runs only while that window is open, on one address, and offers nothing else.
const http = require('node:http'), fs = require('node:fs'), os = require('node:os');
const PORT = 47810;

// ---- QR code, version 3 with medium error correction (up to 42 letters, one block), as rows of 0 and 1 ----
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 285; }
const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function check(data, n) { let g = [1]; for (let i = 0; i < n; i++) { const h = [...g, 0]; g.forEach((v, k) => { h[k + 1] ^= mul(v, EXP[i]); }); g = h; } const r = [...data, ...new Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) g.forEach((v, k) => { r[i + k] ^= mul(v, f); }); } return r.slice(data.length); }
function qr(text) {
  const S = 29, bytes = [...Buffer.from(text)]; if (bytes.length > 42) throw new Error('Too long for the code'); let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('') + '0000'; bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const data = bits.match(/.{8}/g).map(b => parseInt(b, 2)); for (let i = 0; data.length < 44; i++) data.push(i % 2 ? 17 : 236); const flow = [...data, ...check(data, 26)].map(b => b.toString(2).padStart(8, '0')).join('') + '0000000';
  const base = Array.from({ length: S }, () => new Array(S).fill(null)), square = (r, c, n, f) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (base[r + i]?.[c + j] !== undefined) base[r + i][c + j] = f(i, j) ? 1 : 0; }, eye = (i, j) => { const d = Math.max(Math.abs(i - 4), Math.abs(j - 4)); return d !== 4 && d !== 2; };
  square(-1, -1, 9, eye); square(-1, S - 8, 9, eye); square(S - 8, -1, 9, eye); square(20, 20, 5, (i, j) => Math.max(Math.abs(i - 2), Math.abs(j - 2)) !== 1); for (let i = 8; i < S - 8; i++) base[6][i] = base[i][6] = i % 2 ? 0 : 1;
  const A = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]], B = [...Array.from({ length: 7 }, (_, i) => [S - 1 - i, 8]), ...Array.from({ length: 8 }, (_, i) => [8, S - 8 + i])]; for (const [r, c] of [...A, ...B]) base[r][c] = 0; base[S - 8][8] = 1;
  const MASKS = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
  const made = MASKS.map((mask, m) => {
    const g = base.map(r => [...r]); let k = 0, up = true; for (let c = S - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < S; i++) { const r = up ? S - 1 - i : i; for (const x of [c, c - 1]) if (base[r][x] === null) g[r][x] = Number(flow[k++]) ^ (mask(r, x) === 0 ? 1 : 0); } up = !up; }
    let f = m << 10; for (let i = 14; i > 9; i--) if (f >> i & 1) f ^= 0x537 << (i - 10); f = ((m << 10) | f) ^ 0x5412; for (let i = 0; i < 15; i++) { const v = f >> (14 - i) & 1; g[A[i][0]][A[i][1]] = v; g[B[i][0]][B[i][1]] = v; }
    let bad = 0; for (const l of [...g, ...g[0].map((_, c) => g.map(r => r[c]))]) { const t = l.join(''); for (const n of t.match(/0{5,}|1{5,}/g) || []) bad += n.length - 2; bad += 40 * (t.split('00001011101').length + t.split('10111010000').length - 2); } for (let r = 1; r < S; r++) for (let c = 1; c < S; c++) if (g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) bad += 3; return { g, bad };
  });
  return made.sort((a, b) => a.bad - b.bad)[0].g.map(r => r.join(''));
}

/** Addresses of this laptop on home networks, Wi-Fi first. */
function homes(all = os.networkInterfaces()) { return Object.entries(all).flatMap(([name, l]) => l.filter(a => a.family === 'IPv4' && !a.internal && !/vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback/i.test(name) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a => ({ name, address: a.address }))).sort((a, b) => /wi-?fi|wlan|wireless/i.test(b.name) - /wi-?fi|wlan|wireless/i.test(a.name)).map(a => a.address); }

const PAGE = name => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name} for this phone</title><style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(90% 50% at 50% 0,#16382f,#050506 75%);color:#f4f4f6;font:17px/1.5 system-ui,sans-serif;padding:14vh 24px 40px}main{max-width:460px;margin:auto}h1{font-size:34px;line-height:1.12;letter-spacing:-.02em;margin:0 0 10px}p{color:#b9b9c2;margin:0 0 26px}a{display:block;text-align:center;background:#8ff0cb;color:#06110d;font-weight:700;font-size:19px;padding:18px;border-radius:30px;text-decoration:none}ol{padding-left:22px;margin:34px 0 0;display:grid;gap:14px;color:#d6d6dc}b{color:#fff}</style>
<main><h1>Put ${name} on this phone</h1><p>It comes straight from your laptop, not from the internet.</p><a href="/${name}.apk" download="${name}.apk">Download ${name}</a>
<ol><li>If the browser warns about the file, choose <b>Keep</b> or <b>Download anyway</b>.</li><li>Open the file from the download message. If Android asks, allow your browser to <b>install unknown apps</b>, then go back.</li><li>If Play Protect stops it, tap <b>More details</b>, then <b>Install anyway</b>.</li><li>Open ${name} and type its code on the laptop.</li></ol></main></html>`;

/** Starts giving out `file`. news({ step: 'open' | 'part' | 'sent', part }) follows one phone. */
async function give({ file, name, news = () => {}, address = homes()[0], port = PORT }) {
  if (!address) throw new Error('This laptop is not on a home network. Connect it to the same Wi-Fi as the phone.'); const size = fs.statSync(file).size;
  const server = http.createServer((q, r) => {
    const u = q.url.split('?')[0]; if (!['GET', 'HEAD'].includes(q.method)) { r.writeHead(405); return r.end(); }
    if (u === '/') { news({ step: 'open' }); const b = Buffer.from(PAGE(name)); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': b.length, 'cache-control': 'no-store' }); return r.end(q.method === 'HEAD' ? undefined : b); }
    if (u !== `/${name}.apk`) { r.writeHead(404); return r.end(); }
    const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''), from = m ? Number(m[1]) : 0, to = m && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1; if (from > to) { r.writeHead(416, { 'content-range': `bytes */${size}` }); return r.end(); }
    r.writeHead(m ? 206 : 200, { 'content-type': 'application/vnd.android.package-archive', 'content-disposition': `attachment; filename="${name}.apk"`, 'content-length': to - from + 1, 'accept-ranges': 'bytes', 'cache-control': 'no-store', ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }) }); if (q.method === 'HEAD') return r.end();
    news({ step: 'part' }); const s = fs.createReadStream(file, { start: from, end: to }); s.on('error', () => r.destroy()); r.on('close', () => s.destroy()); r.on('finish', () => { if (to === size - 1) news({ step: 'sent' }); }); s.pipe(r);
  });
  const listen = p => new Promise((ok, no) => { server.once('error', no); server.listen(p, address, () => { server.off('error', no); ok(); }); }); await listen(port).catch(e => { if (e.code !== 'EADDRINUSE' && e.code !== 'EACCES') throw e; return listen(0); });
  const url = `http://${address}:${server.address().port}`; return { url, code: qr(url), stop() { server.close(); server.closeAllConnections(); } };
}
module.exports = { give, qr, homes };
