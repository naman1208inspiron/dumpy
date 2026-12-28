// This year's photos of one person, for that person's phone: the whole list, so that counts are right, and small copies
// of a few hundred that are no longer on the phone, so that there is something to look at.
const crypto = require('node:crypto'), fs = require('node:fs'), sharp = require('sharp');
const sha = s => crypto.createHash('sha1').update(String(s)).digest('hex'), SHOT = /^screenshot/i, FORWARD = /whatsapp|-WA\d/i;

/** [id, taken, video, width, height, favourite, seconds, name, size, colour, has a picture, latitude, longitude], oldest first. */
function yearRows(lib, who, here = new Set(), now = new Date()) {
  const from = now.getFullYear() - (now.getMonth() < 2 ? 1 : 0), all = lib.db.all("SELECT id,taken_at,kind,width,height,favorite,duration,name,size,color,thumb,lat,lon FROM media WHERE trashed_at IS NULL AND live_of IS NULL AND hidden=0 AND profile_id=? AND date_source NOT IN ('guess','month','year') AND taken_at>=? ORDER BY taken_at,id", who, `${from}-01-01`);
  const can = all.filter(r => r.thumb === 1 && !here.has(r.id)), pics = new Set(), take = (l, n) => l.slice(0, n).forEach(r => pics.add(r.id)), seen = can.filter(r => !SHOT.test(r.name)), days = new Map(), months = new Map();
  // The order within a month hangs on the photo alone, so one new photo does not change which ones are chosen.
  const order = l => l.map(r => [r.favorite ? 0 : FORWARD.test(r.name) ? 2 : 1, sha(r.id), r]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).map(x => x[2]);
  for (const r of seen) { const m = r.taken_at.slice(0, 7); months.set(m, [...months.get(m) || [], r]); } for (const l of months.values()) take(order(l), 25);
  for (const y of new Set(all.map(r => r.taken_at.slice(0, 4)))) {
    const l = all.filter(r => r.taken_at.startsWith(y) && !SHOT.test(r.name)), films = l.filter(r => r.kind === 'video'), is = r => r && can.includes(r) && pics.add(r.id); is(films.reduce((b, r) => (r.duration || 0) > (b?.duration || 0) ? r : b, null)); is(films.reduce((b, r) => r.size > (b?.size || 0) ? r : b, null));
    days.clear(); for (const r of l) { const d = r.taken_at.slice(0, 10); days.set(d, (days.get(d) || 0) + 1); } const busy = [...days].reduce((b, x) => x[1] > b[1] ? x : b, ['', 0])[0]; if (busy) take(order(seen.filter(r => r.taken_at.startsWith(busy))), 12); take(order(can.filter(r => SHOT.test(r.name) && r.taken_at.startsWith(y))), 9);
  }
  return all.map(r => [r.id, r.taken_at, r.kind === 'video' ? 1 : 0, r.width || 3, r.height || 4, r.favorite ? 1 : 0, r.duration || 0, r.name, r.size, r.color || '#1C1C20', pics.has(r.id) ? 1 : 0, r.lat || null, r.lon || null]);
}
async function small(lib, id, still) {
  const r = lib.row(id); if (!r) return null; let f = lib.abs(r.rel_path); if (r.kind === 'video') f = await still(f, 1080) || lib.thumbPath(id); else if (/\.hei[cf]$/i.test(r.name)) { f = lib.previewPath(id); if (!fs.existsSync(f)) await lib.heicToJpeg(lib.abs(r.rel_path), f); }
  const make = x => sharp(x, { failOn: 'none' }).rotate().resize(1080, 1080, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 76 }).toBuffer(); return make(f).catch(() => make(lib.thumbPath(id))).catch(() => null);
}
/** `have` is the stamp of the list the phone already holds. Returns how many pictures went over, or null when nothing was due. */
async function giveYear({ line, lib, who, here, have, still = async () => null, stop = () => false, now }) {
  const rows = yearRows(lib, who, here, now), text = rows.map(r => JSON.stringify(r) + '\n'), stamp = sha(text.join('')); if (stamp === have) return null;
  const list = async mark => { let part = '', first = 1; const send = async () => { await line.post(`/year?first=${first}`, part); first = 0; part = ''; }; for (const t of text) { if (part.length + t.length > 3e5) await send(); part += t; } await send(); await line.post(`/yeardone?stamp=${mark}`); };
  // The numbers first, under a stamp of their own: they are right even if the phone leaves before the last picture. The rest follows next time.
  const half = sha('half' + stamp); if (have !== half) await list(half);
  const { need } = await line.post('/yearwant', rows.filter(r => r[10]).map(r => r[0]).join('\n')); let n = 0, bad = 0;
  await Promise.all([0, 1].map(async () => { while (need.length && !stop()) { const id = need.shift(), b = await small(lib, id, still); if (b) try { await line.post(`/yearpic?id=${id}`, b); n++; } catch (e) { if (++bad > 3) throw e; } } }));
  if (!stop()) await list(stamp); return n;
}
module.exports = { yearRows, giveYear };
