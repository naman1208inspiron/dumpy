// Builds a pretend phone full of generated pictures and clips. Run: npm run sample
const fs = require('node:fs'), path = require('node:path'), sharp = require('sharp');
const root = path.resolve(__dirname, '..', 'sample', 'phone');
sharp.cache(false);
let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)], pad = n => String(n).padStart(2, '0');
const SKY = [['#f7b267', '#f25c54', '#5b2a55'], ['#bfe3f5', '#6fb1dc', '#1f5e8a'], ['#fde2b3', '#e79a6b', '#54688f'], ['#cdeedd', '#6bbfa6', '#1d5a5c'], ['#312a5c', '#8a4d8f', '#f29e84'], ['#e9f1f7', '#a8c3d8', '#53708c'], ['#ffd6e0', '#e58ba5', '#6a3b63']];
function art(w, h) {
  const [a, b, c] = pick(SKY), type = Math.floor(R() * 4); let s = `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${R() > .5 ? b : a}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * (.2 + R() * .6)}" cy="${h * (.2 + R() * .3)}" r="${h * (.04 + R() * .09)}" fill="#fff6dc" opacity=".9"/>`;
  if (type < 2) for (let l = 0; l < 5; l++) { let y = h * (.42 + l * .12), d = `M0 ${h}L0 ${y}`; for (let x = 0; x <= w; x += w / 14) { y += (R() - .5) * h * .1; d += `L${x} ${y}`; } s += `<path d="${d}L${w} ${h}Z" fill="${c}" opacity="${.25 + l * .17}"/>`; }
  else if (type === 2) for (let l = 0; l < 3; l++) for (let x = -20; x < w; ) { const bw = w * (.04 + R() * .07), bh = h * (.2 + R() * .35 - l * .06); s += `<rect x="${x}" y="${h - bh}" width="${bw}" height="${bh}" fill="${c}" opacity="${.35 + l * .25}"/>`; if (l === 2) for (let i = 0; i < 8; i++) s += `<rect x="${x + bw * (.15 + R() * .6)}" y="${h - bh * R()}" width="${bw * .1}" height="${h * .014}" fill="#ffe09a"/>`; x += bw * 1.06; }
  else { s += `<rect y="${h * .56}" width="${w}" height="${h}" fill="${c}"/>`; for (let i = 0; i < 60; i++) s += `<rect x="${R() * w}" y="${h * (.57 + R() * .43)}" width="${w * (.03 + R() * .12)}" height="${h * .004}" fill="#fff" opacity="${R() * .4}"/>`; }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${s}</svg>`);
}
const noise = new Map();
const grain = (w, h) => { const k = w + 'x' + h; if (!noise.has(k)) noise.set(k, sharp({ create: { width: w, height: h, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 30 } } }).png({ compressionLevel: 0 }).toBuffer()); return noise.get(k); };
const cam = path.join(root, 'DCIM', 'Camera'), wa = path.join(root, 'Android', 'media', 'WhatsApp Images'), sh = path.join(root, 'Pictures', 'Screenshots');
async function photos() {
  const now = Date.now(), days = []; for (let i = 0; i < 40; i++) days.push(new Date(now - (i < 14 ? R() * 60 : 60 + R() * 1300) * 864e5));
  const td = new Date(); for (const y of [1, 2]) days.push(new Date(td.getFullYear() - y, td.getMonth(), td.getDate(), 16, 20));
  const jobs = []; for (const d of days) for (let k = 0, n = 1 + Math.floor(R() * 5); k < n; k++) {
    const t = new Date(d.getTime() + k * 260000), big = R() > .8, [w, h] = pick([[1200, 900], [900, 1200], [1280, 720], [1000, 1000]]), st = t.getFullYear() + pad(t.getMonth() + 1) + pad(t.getDate()), tm = pad(t.getHours()) + pad(t.getMinutes()) + pad(t.getSeconds()), src = R();
    jobs.push({ t, w: big ? w * 2 : w, h: big ? h * 2 : h, big, svg: art(w, h), f: src > .25 ? path.join(cam, `IMG_${st}_${tm}.jpg`) : src > .1 ? path.join(wa, `IMG-${st}-WA${pad(k)}${pad(jobs.length)}.jpg`) : path.join(sh, `Screenshot_${st}-${tm}.jpg`) });
  }
  const one = async j => {
    const e = j.t; let img = sharp(j.svg).resize(j.w, j.h); if (j.big) img = img.composite([{ input: await grain(j.w, j.h), blend: 'soft-light' }]);
    await img.jpeg({ quality: j.big ? 97 : 88 }).withExif({ IFD0: { Make: 'Sample', Model: 'Phone 1' }, IFD2: { DateTimeOriginal: `${e.getFullYear()}:${pad(e.getMonth() + 1)}:${pad(e.getDate())} ${pad(e.getHours())}:${pad(e.getMinutes())}:${pad(e.getSeconds())}` } }).toFile(j.f); fs.utimesSync(j.f, e, e);
  };
  for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(one));
  console.log(jobs.length, 'photos');
}
// Pads a short clip with an ignorable MP4 "free" box so the sample phone has properly large videos.
function clips() {
  const src = fs.readdirSync(path.join(__dirname, 'clips')).map(f => fs.readFileSync(path.join(__dirname, 'clips', f)));
  [[74, 5], [31, 20], [118, 150], [22, 420], [57, 800]].forEach(([mb, ago], i) => {
    const free = Buffer.alloc(mb * 1e6, i + 1), t = new Date(Date.now() - ago * 864e5), f = path.join(cam, `VID_${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}_18${pad(10 + i)}00.mp4`);
    free.writeUInt32BE(free.length, 0); free.write('free', 4, 'latin1');
    fs.writeFileSync(f, Buffer.concat([src[i % src.length], free])); fs.utimesSync(f, t, t);
  });
}
for (const d of [cam, wa, sh]) fs.mkdirSync(d, { recursive: true });
photos().then(clips).catch(e => { console.error(e); process.exit(1); });
