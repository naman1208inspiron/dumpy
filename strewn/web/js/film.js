// Recap videos. A film is a pure function of time: paint(t) always draws the same picture, so the preview and the saved file match.
import { random, clamp, fade, mix, lum, surface } from './art.js';
import { item, textBox } from './draw.js';
import { build, wants, TEMPLATES } from './boards.js';
import { TRACKS, compose } from './music.js';
import { MONTHS } from './pick.js';
import { mp4, fromPhone } from './mp4.js';
import { datesFor, drawDate } from './dates.js'; export { DATES, datesFor } from './dates.js';
export const W = 1080, H = 1920, FPS = 30;
export const STYLES = [{ id: 'flash', name: 'Flash cuts', track: 'rush', grade: 'flash' }, { id: 'shutter', name: 'Shutter', track: 'rush', grade: 'flash' }, { id: 'slices', name: 'Slices', track: 'rush', grade: 'flash' }, { id: 'pile', name: 'Pile up', track: 'rush', grade: 'warm' }, { id: 'reel', name: 'Film run', track: 'rush', grade: 'warm' }, { id: 'poster', name: 'Posters', track: 'rush', grade: 'flash' }, { id: 'tunnel', name: 'Zoom through', track: 'golden', grade: 'warm' }, { id: 'months', name: 'One a month', track: 'golden', grade: 'warm' }, { id: 'lag', name: 'FPS lag', track: 'rush', grade: 'flash' }, ...['keepsake', 'silk', 'dark', 'diary', 'roll', 'posted', 'cutout', 'locket', 'picnic', 'haze'].map(id => ({ id, name: TEMPLATES.find(t => t.id === id).name, board: true, track: { dark: 'rush', cutout: 'rush', locket: 'drift', haze: 'drift', silk: 'drift' }[id] || 'golden' }))];
const out = t => 1 - (1 - clamp(t, 0, 1)) ** 3, pop = t => { t = clamp(t, 0, 1); return 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2; };
// ---- whole photos ----
// A photo in a recap is never cut or turned: it is shown complete, over a soft copy of itself that fills the screen.
const soft = new WeakMap(), small = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function behind(g, img, a = 1) {
  g.save(); g.globalAlpha *= a; if (!img) { g.fillStyle = '#1a1218'; g.fillRect(0, 0, W, H); g.restore(); return; }
  let c = soft.get(img); if (!c) { const t = small(14, 25), k = Math.max(14 / img.width, 25 / img.height), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, (14 - img.width * k) / 2, (25 - img.height * k) / 2, img.width * k, img.height * k); c = small(90, 160); const y = c.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(t, -4, -7, 98, 174); y.fillStyle = 'rgba(10,5,12,.45)'; y.fillRect(0, 0, 90, 160); soft.set(img, c); }
  g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H); g.restore();
}
/** Width to height, the way the photo is meant to be looked at. */
export const aspect = (p, img) => p?.w && p?.h ? clamp(p.w / p.h, .3, 4) : img ? clamp(img.width / img.height, .3, 4) : .75;
/** The largest box of that shape inside w by h. */
export const within = (a, w, h) => a > w / h ? [w, w / a] : [h * a, h];
export function whole(g, img, x, y, w, h, zoom = 1) { if (!img) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, y, w, h); return; } const [iw, ih] = within(img.width / img.height, w * zoom, h * zoom); g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }
/** Places a few photos in rows, in their order, all of them whole and as large as they fit. Returns [x, y, w, h] for each. */
export function rowsOf(shapes, w, h, gap = 10) {
  let best = null, most = 0; const n = shapes.length;
  for (let m = 0; m < 1 << (n - 1); m++) {
    const rows = [[0]]; for (let i = 1; i < n; i++) if (m >> (i - 1) & 1) rows.push([i]); else rows.at(-1).push(i);
    const high = rows.map(r => (w - gap * (r.length - 1)) / r.reduce((s, i) => s + shapes[i], 0)), k = Math.min(1, (h - gap * (rows.length - 1)) / high.reduce((a, b) => a + b, 0)); let area = 0, least = Infinity; rows.forEach((r, j) => r.forEach(i => { const a = shapes[i] * (high[j] * k) ** 2; area += a; least = Math.min(least, a); })); area += least * n * .6; if (area <= most) continue; most = area;
    const total = high.reduce((a, b) => a + b, 0) * k + gap * (rows.length - 1); let y = (h - total) / 2; best = []; rows.forEach((r, j) => { const hh = high[j] * k; let x = (w - r.reduce((s, i) => s + shapes[i] * hh, 0) - gap * (r.length - 1)) / 2; for (const i of r) { best[i] = [x, y, shapes[i] * hh, hh]; x += shapes[i] * hh + gap; } y += hh + gap; });
  } return best;
}
export const words = (g, t, x, y, size, font, c, max, extra = {}) => { const o = { k: 'text', t, x, y, size, font, c, max, r: 0, ...extra }; item(g, {}, o, null, 1, -1e6, 1e9, extra.move); return textBox(o); };
/** How many photos suit a recap of this kind. */
export const plenty = (style, year) => style === 'months' ? 24 : style === 'lag' ? 10 : STYLES.find(s => s.id === style)?.board ? wants(style, year ? 11 : 7, 'story') : year ? 44 : 22;

/** The most photos a recap of this kind can hold and still be worth watching to the end. */
export const holds = style => STYLES.find(s => s.id === style)?.board ? wants(style, PAGES, 'story') : { vlog: 60, tunnel: 150, pile: 600, reel: 500, months: 24, lag: 40 }[style] || 700;
// How long the last page stays. Without the numbers it is only a short goodbye.
const tail = o => o.beat * (o.numbers === false ? 3 : 6), PAGES = 60;

/** o: { numbers: false leaves out the page with numbers at the end, dates: how days are shown (see dates.js) or 'none',
 *  style, photos, title, sub, year, stats:{photos, videos, days}, track, seed, grade } */
export function film(o) { o = { ...o, photos: [...o.photos].sort((a, b) => a.t - b.t) }; /* a recap tells the time in order */ const s = STYLES.find(s => s.id === o.style) || STYLES[0], bpm = o.bpm || TRACKS[o.track || s.track].bpm, beat = 60 / bpm; const f = (s.board ? glide : { tunnel, months, lag }[s.id] || flash)({ ...o, beat, bpm }); f.grade ||= s.grade; f.photos = o.photos; const how = o.dates || datesFor(s.id), paint = f.paint, from = o.photos[0]?.t, to = o.photos.at(-1)?.t; f.dates = how; f.paint = (g, t, pic, k) => { paint(g, t, pic, k); const n = how === 'none' ? null : f.now(t); if (n) drawDate(how, g, n.p, { e: n.e, ink: n.ink || '#FFFFFF', from, to, year: o.year }); }; return f; }
function ending(g, o, t, scale, c = '#0C060D', ink = '#FFE3EC', pink = '#FF5C93', font = 'SixCaps') {
  g.fillStyle = c; g.fillRect(0, 0, W, H); if (o.numbers === false) { const k = out(t / .5); g.globalAlpha = k; words(g, o.title, W / 2, H * .47 + (1 - k) * 80, font === 'SixCaps' ? 620 : 260, font, pink, W * .84); words(g, o.sub, W / 2, H * .64, 46, 'Text', ink, W * .8); g.globalAlpha = 1; return; } const n = v => v.toLocaleString('en'), rows = [[n(o.stats.photos), o.stats.photos === 1 ? 'photo' : 'photos'], ...(o.stats.videos ? [[n(o.stats.videos), o.stats.videos === 1 ? 'video' : 'videos']] : []), [n(o.stats.days), o.stats.days === 1 ? 'day with a picture' : 'days with a picture']], gap = 400, y0 = H * .44 - (rows.length - 1) * gap / 2;
  rows.forEach(([a, b], i) => { const k = out((t - i * o.beat * .5) / .45), y = y0 + i * gap; if (k <= 0) return; g.globalAlpha = k; words(g, a, W / 2, y + (1 - k) * 90, font === 'SixCaps' ? 330 : 220, font, i ? ink : pink, W * .84, { track: font === 'SixCaps' ? .03 : 0 }); words(g, b, W / 2, y + 185 + (1 - k) * 90, 46, 'Text', ink, W * .8); g.globalAlpha = 1; }); const k = out((t - o.beat * 1.7) / .5); g.globalAlpha = k; words(g, o.title, W / 2, H * .87, 120, 'BodoniI', ink, W * .82); g.globalAlpha = 1; void scale;
}
// ---- fast cuts on the beat ----
export const isWide = p => aspect(p) > 1.05;
/**
 * Decides what is on the screen in every beat. Upright photos get the screen to themselves; lying ones wait for each other
 * and are stacked in threes; one that stays alone gets words above and below. With many photos more of them share a screen,
 * so everything still fits in about a minute and a half. A photo never leaves its month and moves by a few places at most.
 */
export function planCuts(photos, year, solo) {
  const per = photos.length / 170, tallSizes = solo ? [1] : per <= 1.05 ? [1, 1, 1, 4, 1, 1, 1, 1] : per <= 2 ? [1, 4, 1, 1, 4] : per <= 3 ? [1, 4, 9, 4] : [4, 9, 9], wideSize = solo ? 1 : per <= 2 ? 3 : 8, cuts = [], order = []; let k = 0;
  const speed = solo ? per <= 1 ? 1 : per <= 2 ? .5 : .25 : 1, put = (list, kind) => { const n = list.length; cuts.push({ kind, from: order.length, n, beats: kind === 'month' ? 1 : n === 1 ? kind === 'words' ? 2 : speed : per > 3 ? 1.5 : 2 }); order.push(...list); };
  for (let i = 0; i < photos.length;) {
    const m = new Date(photos[i].t).getMonth(); let end = i; while (end < photos.length && (!year || new Date(photos[end].t).getMonth() === m)) end++;
    if (year) { put([], 'month'); cuts.at(-1).name = MONTHS[m]; } let tall = [], wide = [], since = 0; const flat = () => { if (wide.length) put(wide, wide.length < 3 && !solo ? 'words' : wide.length === 1 ? 'one' : 'many'); wide = []; }, up = () => { if (tall.length === 1 || tall.length > 3) put(tall, tall.length === 1 ? 'one' : 'many'); else tall.forEach(p => put([p], 'one')); tall = []; };
    for (; i < end; i++) { const p = photos[i]; if (!solo && isWide(p)) { if (!wide.length) since = i; wide.push(p); if (wide.length >= wideSize) flat(); } else { tall.push(p); if (tall.length >= tallSizes[k % tallSizes.length]) { up(); k++; } } if (wide.length && i - since > 9) flat(); }
    up(); flat();
  }
  return { cuts, order };
}
const POSTERS = [['#FF5C93', '#5A0A2C'], ['#0F5A4A', '#8FE3C4'], ['#F7E6DF', '#C8284E'], ['#4B2470', '#E7B9FF'], ['#B3123F', '#FFD2DE'], ['#141013', '#FF7E9F']];
function flash(o) {
  const id = o.style, { beat, year } = o, solo = id === 'pile' || id === 'reel', plan = planCuts(o.photos, year, solo), { cuts } = plan, photos = plan.order, pink = { shutter: '#FFFFFF', slices: '#9FE8CF', pile: '#FFB3C6', reel: '#FF9470', poster: '#FF5C93' }[id] || '#FF5C93', R = random(o.seed), start = beat * 4;
  let t = start; for (const c of cuts) { c.at = t; t += c.beats * beat; c.end = t; c.r = R(); } const end = t, dur = end + tail(o);
  // Where the photos of a cut go. Words need the room above and below, so those photos stay in the middle.
  for (const c of cuts) { if (!c.n) continue; const l = photos.slice(c.from, c.from + c.n), poster = id === 'poster', pad = c.n > 1 ? 14 : 0, x = poster ? 90 : pad, y = c.kind === 'words' ? c.n === 1 ? 430 : 210 : poster ? 200 : c.n > 1 ? 30 : 0; c.boxes = rowsOf(l.map(p => aspect(p)), W - x * 2, H - y * 2, c.kind === 'words' ? 24 : 14).map(([a, b, w, h]) => [a + x, b + y, w, h]); }
  const find = t => { let a = 0, b = cuts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (cuts[m].at <= t) a = m; else b = m - 1; } return a; }, need = (c, t, live) => photos.slice(c.from, c.from + c.n).map((p, j) => ({ p, px: Math.max(c.boxes[j][2], c.boxes[j][3]), ...(live && c.n < 4 && { at: t - c.at }) }));
  const intro = [...photos].sort((a, b) => (b.s || 0) - (a.s || 0)).slice(0, 6).sort((a, b) => a.t - b.t), opener = t => intro[Math.floor(t / beat * 1.5) % intro.length], shots = cuts.filter(c => c.n), nth = new Map(shots.map((c, i) => [c, i]));
  const label = p => { const d = new Date(p.t); return [year ? MONTHS[d.getMonth()].toUpperCase() : ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][d.getDay()], `${d.getDate()} ${MONTHS[d.getMonth()]}`]; };
  // The filmstrip: every photo has its place on one long strip that stops on each of them.
  const strip = id === 'reel' ? (() => { const spots = []; let y = 0; for (const p of photos) { const [w, h] = within(aspect(p), 860, 1420); spots.push([y, w, h]); y += h + 56; } return spots; })() : null, prints = 5;
  function print(g, img, x, y, w, h, m = 26) { g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 44; g.shadowOffsetY = 16; g.fillStyle = '#FFFDFB'; g.fillRect(x - m, y - m, w + m * 2, h + m * 2); g.restore(); whole(g, img, x, y, w, h); }
  function content(g, c, e, get, still) {
    const z = still ? 1 : .955 + .045 * out(e / .24); c.boxes.forEach(([x, y, w, h], j) => { const step = c.n < 2 ? 0 : c.n === 3 || c.kind === 'words' ? beat * .45 : beat * 1.2 / c.n, k = j && !still ? out((e - j * step) / .24) : 1; if (k <= 0) return; g.save(); g.globalAlpha *= clamp(k * 1.7, 0, 1); g.translate(x + w / 2 + (1 - k) * (j % 2 ? 1 : -1) * W * .5, y + h / 2); if (c.n > 1) g.scale(j ? .9 + .1 * k : z, j ? .9 + .1 * k : z); if (id === 'poster') print(g, get(j), -w / 2, -h / 2, w, h, 16); else whole(g, get(j), -w / 2, -h / 2, w, h); g.restore(); });
    if (c.kind !== 'words') return; const p = photos[c.from], [a, b] = label(p), k = still ? 1 : out(e / .3), top = c.boxes[0][1], low = c.boxes.at(-1), foot = low[1] + low[3], ink = id === 'poster' ? POSTERS[nth.get(c) % POSTERS.length][1] : '#fff'; words(g, a, W / 2 - (1 - k) * 160, top / 2 + 10, Math.min(620, top * 1.05), 'SixCaps', id === 'flash' ? pink : ink, W * .88, { track: .02 }); words(g, b, W / 2 + (1 - k) * 160, foot + (H - foot) / 2 - 20, Math.min(150, (H - foot) * .42), 'BodoniI', ink, W * .84);
  }
  return {
    dur, beat: o.bpm, cuts,
    needs(t) {
      if (t < start) return [{ p: opener(t), px: H }]; if (t >= end) return []; const i = find(t), c = cuts[i]; if (!c.n) return cuts[i + 1]?.n ? need(cuts[i + 1], t) : [];
      if (id === 'pile') return Array.from({ length: prints }, (_, j) => c.from - j).filter(j => j >= 0).map((j, n) => ({ p: photos[j], px: 1200, ...(!n && { at: t - c.at }) })); if (id === 'reel') return [c.from, c.from + 1, c.from - 1].filter(j => photos[j]).map((j, n) => ({ p: photos[j], px: n ? 720 : 1420, ...(!n && { at: t - c.at }) }));
      const was = id === 'slices' && t - c.at < .4 && cuts[i - 1]?.n ? need(cuts[i - 1], t) : []; return [...need(c, t, true), ...was];
    },
    now(t) { if (t < start || t >= end) return null; const c = cuts[find(t)]; return !c.n || c.kind === 'words' ? null : { p: photos[c.from], e: t - c.at }; },
    paint(g, t, pic) {
      if (t < start) { const img = pic(opener(t), H); behind(g, img); whole(g, img, 0, 0, W, H); g.fillStyle = 'rgba(12,4,12,.46)'; g.fillRect(0, 0, W, H); const word = o.title.toUpperCase(); for (let r = 0; r < 3; r++) { const k = out((t - r * beat * .5) / .5); if (k > 0) words(g, word, W / 2 + (1 - k) * (r % 2 ? -1 : 1) * W, H * (.25 + r * .25), 560, 'SixCaps', r === 1 ? '#FFFFFF' : pink, W * .93, r === 1 ? { track: .02 } : { line: 5, track: .02 }); } words(g, o.sub, W / 2, H * .93, 40, 'Text', '#fff', W * .86); return; }
      if (t >= end) { ending(g, o, t - end, 1, { pile: '#35101F', reel: '#0B0709', slices: '#0A2A23' }[id], undefined, pink); return; }
      const i = find(t), c = cuts[i], e = t - c.at, get = j => { const b = c.boxes[j]; return pic(photos[c.from + j], Math.max(b[2], b[3]), c.n < 4 ? e : undefined); };
      if (c.kind === 'month') { const n = cuts[i + 1], q = n?.n && photos[n.from]; behind(g, q && pic(q, Math.max(n.boxes[0][2], n.boxes[0][3]))); g.fillStyle = fade({ shutter: '#000000', slices: '#0A3A2F', pile: '#5C1631', reel: '#160B0E', poster: '#B3123F' }[id] || '#A50D46', .84); g.fillRect(0, 0, W, H); const k = out(e / .22); words(g, c.name.toUpperCase(), W / 2, H / 2, 1350, 'SixCaps', '#fff', W * .92, { move: { s: 1.35 - .35 * k, a: k } }); return; }
      if (id === 'pile') {
        // Prints dropped on a table, one on the other. Every one is seen whole while it is on top.
        g.fillStyle = '#35101F'; g.fillRect(0, 0, W, H); const s = g.createRadialGradient(W / 2, H * .42, 100, W / 2, H / 2, 1200); s.addColorStop(0, 'rgba(255,170,190,.2)'); s.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
        for (let j = prints - 1; j >= 0; j--) { const n = c.from - j; if (n < 0) continue; const p = photos[n], [w, h] = within(aspect(p), 900, 1440), v = random(o.seed + n * 31), k = j ? 1 : out(e / .2), img = pic(p, 1200, j ? undefined : e); if (!img) continue; /* no paper without its picture: the one below stays on top */ g.save(); g.translate(W / 2 + (v() - .5) * 90, H / 2 + (v() - .5) * 130); g.rotate((v() - .5) * .17 + (1 - k) * .12); g.scale(1.35 - .35 * k, 1.35 - .35 * k); g.globalAlpha = clamp(k * 2.4, 0, 1); print(g, img, -w / 2, -h / 2, w, h); g.restore(); } return;
      }
      if (id === 'reel') {
        const n = c.from, k = out(e / Math.min(.26, (c.end - c.at) * .8)), mid = j => strip[j][0] + strip[j][2] / 2, y = n ? mid(n - 1) + (mid(n) - mid(n - 1)) * k : mid(0); g.fillStyle = '#0B0709'; g.fillRect(0, 0, W, H); behind(g, pic(photos[n], 1420), .5); g.fillStyle = '#0B0709'; g.fillRect(70, 0, W - 140, H);
        g.fillStyle = 'rgba(255,236,226,.82)'; const off = -(y % 92); for (let v = off - 92; v < H + 92; v += 92) for (const x of [84, W - 84 - 26]) { g.beginPath(); g.roundRect(x, v + 24, 26, 44, 7); g.fill(); }
        for (const j of [n - 1, n, n + 1]) { if (!photos[j]) continue; const [q, w, h] = strip[j], x = (W - w) / 2, yy = H / 2 + q - y; if (yy > H || yy + h < 0) continue; whole(g, pic(photos[j], j === n ? 1420 : 720, j === n ? e : undefined), x, yy, w, h); if (j !== n) { g.fillStyle = `rgba(11,7,9,${j < n ? .55 * k : .55})`; g.fillRect(x, yy, w, h); } } return;
      }
      if (id === 'poster') { const n = nth.get(c), [paper, ink] = POSTERS[n % POSTERS.length]; g.fillStyle = paper; g.fillRect(0, 0, W, H); if (c.kind !== 'words') { const [a, b] = label(photos[c.from]), run = (e * 90) % 1000; g.save(); g.globalAlpha = .9; words(g, a, W / 2 + (n % 2 ? -1 : 1) * (40 - run * .08), 118, 165, 'SixCaps', ink, W * .92, { track: .03 }); words(g, b, W / 2, H - 100, 84, 'BodoniI', ink, W * .84); g.restore(); } content(g, c, e, get); return; }
      if (id === 'shutter') {
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H); content(g, c, e, get, c.n === 1); const len = c.end - c.at, a = Math.min(1 - out(e / .13), 1), z = clamp((e - len + .06) / .06, 0, 1), shut = Math.max(a, z) * H / 2; g.fillStyle = '#000'; if (shut > 1) { g.fillRect(0, 0, W, shut); g.fillRect(0, H - shut, W, shut); }
        g.save(); g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 5; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 10; for (const [x, y, u, v] of [[56, 70, 1, 1], [W - 56, 70, -1, 1], [56, H - 70, 1, -1], [W - 56, H - 70, -1, -1]]) { g.beginPath(); g.moveTo(x + 74 * u, y); g.lineTo(x, y); g.lineTo(x, y + 74 * v); g.stroke(); } g.restore(); words(g, `${c.from + c.n} / ${photos.length}`, W / 2, 96, 38, 'Text', '#fff', 500, { glow: 1 }); return;
      }
      behind(g, get(0));
      if (id === 'slices') {
        // The new picture comes in as tall slices, from above and below in turn, over the one before.
        const n = 6, was = cuts[i - 1]; if (e < .4 && was?.n) { behind(g, pic(photos[was.from], Math.max(was.boxes[0][2], was.boxes[0][3]))); content(g, was, 9, j => pic(photos[was.from + j], Math.max(was.boxes[j][2], was.boxes[j][3])), true); } if (e >= .4) { content(g, c, e, get); return; }
        for (let j = 0; j < n; j++) { const k = out((e - j * .022) / .27); if (k <= 0) continue; g.save(); g.beginPath(); g.rect(W * j / n, 0, W / n + 1, H); g.clip(); g.translate(0, (1 - k) * (j % 2 ? H : -H)); behind(g, get(0)); content(g, c, e, get, c.n === 1); g.restore(); } return;
      }
      content(g, c, e, get, false); if (e < .07) { g.fillStyle = `rgba(255,255,255,${.34 * (1 - e / .07)})`; g.fillRect(0, 0, W, H); }
    } };
}
// ---- one picture for every month, on that month's own colour ----
function months(o) {
  const { photos, beat } = o, start = beat * 4, D = beat * 4, end = start + photos.length * D, box = photos.map(p => within(aspect(p), 940, 1290)), at = t => clamp(Math.floor((t - start) / D), 0, photos.length - 1), many = new Set(photos.map(p => new Date(p.t).getFullYear())).size > 1;
  const page = (g, i, e, pic) => { const [paper, ink] = POSTERS[i % POSTERS.length], d = new Date(photos[i].t), [w, h] = box[i], k = out(e / .45); g.fillStyle = paper; g.fillRect(0, 0, W, H); words(g, MONTHS[d.getMonth()].toUpperCase(), W / 2, 235, 420, 'SixCaps', ink, W * .88, { track: .02 }); if (many) words(g, String(d.getFullYear()), W / 2, H - 70, 60, 'BodoniI', ink, W * .5); const s = (.86 + .14 * k) * (1 + e * .008); g.save(); g.translate(W / 2, 1115); g.rotate((1 - k) * (i % 2 ? .07 : -.07)); g.scale(s, s); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 60; g.shadowOffsetY = 18; g.fillStyle = ink; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent'; whole(g, pic(photos[i], Math.max(w, h), e), -w / 2, -h / 2, w, h); g.restore(); };
  return { dur: end + tail(o), beat: o.bpm, now: () => null, needs(t) { if (t >= end) return []; const i = at(t); return [i, i + 1, i - 1].filter(j => photos[j]).map((j, n) => ({ p: photos[j], px: Math.max(...box[j]), ...(!n && t >= start && { at: t - start - j * D }) })); },
    paint(g, t, pic) {
      if (t >= end) { ending(g, o, t - end, 1, '#A50D46'); return; }
      if (t < start) { const n = Math.min(photos.length, 12), c = n > 6 ? 3 : n > 2 ? 2 : 1, r = Math.ceil(n / c); g.fillStyle = '#A50D46'; g.fillRect(0, 0, W, H); for (let i = 0; i < n; i++) { const k = out((t - i * beat * .14) / .4); if (k <= 0) continue; const w = W / c, h = H / r, x = i % c * w, y = Math.floor(i / c) * h, im = pic(photos[i], 700); g.save(); g.globalAlpha = k; g.beginPath(); g.rect(x + 5, y + 5, w - 10, h - 10); g.clip(); g.translate(x, y); g.scale(w / W, h / H); behind(g, im); g.restore(); g.save(); g.globalAlpha = k; whole(g, im, x + 14, y + 14, w - 28, h - 28); g.restore(); } g.fillStyle = 'rgba(80,4,34,.5)'; g.fillRect(0, 0, W, H); const k = out((t - beat * .6) / .5); if (k > 0) words(g, o.title.toUpperCase(), W / 2 + (1 - k) * W, H * .5, 760, 'SixCaps', '#fff', W * .9, { track: .02 }); return; }
      const i = at(t), e = t - start - i * D, k = out(e / .32); if (i && k < 1) page(g, i - 1, D, pic); g.save(); g.beginPath(); g.rect(0, (1 - k) * H, W, H); g.clip(); g.translate(0, (1 - k) * H); page(g, i, e, pic); g.restore();
    } };
}
// ---- clips that stutter, hang and catch up, like a game on a slow computer ----
const LAG = 2 / 15; // one picture lasts this long, so a clip moves at 7.5 pictures a second
/** Where in the clip the picture shown `e` seconds after its start comes from. In every bar: two beats of stutter, one that hangs, one that makes up for it. */
export function lagged(e, beat) { const b = Math.floor(e / beat + 1e-6), bar = Math.floor(b / 4) * 4 * beat, f = e - bar, k = b % 4; return Math.max(0, Math.floor((bar + (k < 2 ? f : k === 2 ? 2 * beat : 2 * beat + (f - 3 * beat) * 2)) / LAG + 1e-6) * LAG); }
function lag(o) {
  const { photos, beat } = o, start = beat * 4, D = beat * (photos.length > 8 ? 4 : 8), end = start + photos.length * D, dur = end + tail(o), at = t => { const i = clamp(Math.floor((t - start) / D), 0, photos.length - 1); return t < start ? [0, t] : [i, i ? t - start - i * D : t]; }, box = photos.map(p => within(aspect(p), W, H));
  return { dur, beat: o.bpm, clips: true, now(t) { if (t < start || t >= end) return null; const [i, e] = at(t); return { p: photos[i], e }; }, needs(t) { if (t >= end) return []; const [i, e] = at(t), a = lagged(e, beat); return [a, Math.max(0, a - LAG)].map(at => ({ p: photos[i], px: H, at })); },
    paint(g, t, pic) {
      if (t >= end) { ending(g, o, t - end, 1, '#0B0709'); return; } const [i, e] = at(t), p = photos[i], a = lagged(e, beat), b = Math.floor(e / beat + 1e-6) % 4, into = e / beat % 1, now = pic(p, H, a), was = pic(p, H, Math.max(0, a - LAG)), [w, h] = box[i], x = (W - w) / 2, y = (H - h) / 2, R = random(o.seed + Math.round(a / LAG) * 7 + Math.floor(e / LAG)); behind(g, pic(p, H));
      const z = b === 3 ? 1.07 - .07 * out(into) : e < .12 ? 1.05 : 1; g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2); if (now) g.drawImage(now, x, y, w, h);
      if (was && now) { g.globalAlpha = .4; g.drawImage(was, x, y, w, h); g.globalAlpha = 1; }
      // While it hangs, strips of the picture slip sideways.
      if (b === 2 && now) for (let j = 0; j < 5; j++) { const v = R(), s = .03 + R() * .08, dx = (R() - .5) * 130; g.drawImage(now, 0, now.height * v * (1 - s), now.width, now.height * s, x + dx, y + h * v * (1 - s), w, h * s); } g.restore();
      if (t < start) { g.fillStyle = 'rgba(8,3,8,.4)'; g.fillRect(0, 0, W, H); const j = Math.floor(t / LAG), v = random(o.seed + j), s = t > beat * 1.8 && t < beat * 2.8; for (const [dx, c] of s ? [[-18, '#FF5C93'], [18, '#9FE8CF'], [0, '#fff']] : [[0, '#fff']]) words(g, o.title.toUpperCase(), W / 2 + dx + (s ? (v() - .5) * 60 : 0), H / 2, 700, 'SixCaps', c, W * .9, { track: .02 }); }
    } };
}
// ---- every photo sits in a frame inside the one before it ----
function tunnel(o) {
  const { photos, beat } = o, D = beat * (photos.length > 60 ? 1 : 2), q = .36, R = random(o.seed), spot = photos.map(() => [(R() - .5) * W * .34, (R() - .5) * H * .34]), intro = beat * 4, end = intro + photos.length * D, dur = end + tail(o), ease = f => f < .5 ? 4 * f ** 3 * .5 + f * .5 : f * .5 + (1 - (2 - 2 * f) ** 3 / 2) * .5;
  const near = (j, f) => j === 0 || (j === 1 && f > .3) ? H : j < 3 ? 700 : 300, at = t => { const u = Math.max(0, t - intro) / D, i = Math.min(photos.length - 1, Math.floor(u)); return [i, clamp(u - i, 0, 1)]; };
  return {
    dur, beat: o.bpm, now: t => { if (t < intro + .35 || t >= end) return null; const [i, f] = at(t); return { p: photos[i], e: f * D }; }, needs: t => { if (t >= end) return []; const [i, f] = at(t); return [0, 1, 2, 3].filter(j => photos[i + j]).map(j => ({ p: photos[i + j], px: near(j, f), at: j ? 0 : f * D })); },
    paint(g, t, pic) {
      if (t >= end) { ending(g, o, t - end, 1, '#2A0F22', '#FBE9EE', '#F6A9C0', 'Gloock'); return; } const [i, f] = at(t), last = i === photos.length - 1; g.save(); g.translate(W / 2, H / 2); let S = last ? 1 : (1 / q) ** ease(f);
      // Each photo is whole on a white print; the soft picture behind it comes up while the camera falls into it.
      const box = p => within(aspect(p), W, H), draw = (p, img) => { const [w, h] = box(p), m = 34; g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 60; g.fillStyle = '#FFFDFB'; g.fillRect(-w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2); g.restore(); whole(g, img, -w / 2, -h / 2, w, h); };
      const first = pic(photos[i], H, f * D), next = photos[i + 1], place = j => { const [w, h] = box(photos[i + j]); return [spot[i + j][0] * w / W, spot[i + j][1] * h / H]; }; g.save(); g.translate(-W / 2, -H / 2); behind(g, first); g.restore();
      if (next) { const a = clamp((f - .5) / .42, 0, 1); if (a > 0) { const [ox, oy] = place(0), fx = ox / (1 - q), fy = oy / (1 - q); g.save(); g.translate(fx * (1 - S), fy * (1 - S)); g.scale(S, S); draw(photos[i], first); g.restore(); g.save(); g.translate(-W / 2, -H / 2); behind(g, pic(next, near(1, f), 0), a * a * (3 - 2 * a)); g.restore(); } }
      for (let j = 0; j < 4 && photos[i + j]; j++) { const [ox, oy] = place(j), veil = next && f > .5; if (j === 0) { g.translate(ox / (1 - q) * (1 - S), oy / (1 - q) * (1 - S)); g.scale(S, S); if (!veil) draw(photos[i], first); } else draw(photos[i + j], pic(photos[i + j], near(j, f), 0)); if (j < 3 && photos[i + j + 1]) { g.translate(ox, oy); g.scale(q, q); if (j === 2) g.globalAlpha = f; } }
      g.restore(); if (t < intro + .35) { const a = 1 - out((t - intro) / .35); g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(24,6,18,.5)'; g.fillRect(0, 0, W, H); const k = out(t / .7); words(g, o.title, W / 2, H * .46 + (1 - k) * 120, 300, 'Gloock', '#fff', W * .86); words(g, o.sub, W / 2, H * .56, 42, 'Text', '#fff', W * .86); g.restore(); }
    } };
}
// ---- the camera travels along a designed board while things land on it ----
function enough(style, n, per) { let s = clamp(Math.round(n / per), 2, 14); while (s < PAGES && wants(style, s, 'story') < n) s++; return s; }
export function toShape(it, p, strip) {
  if (!p?.w || !p?.h) return; const a = aspect(p), [w, h] = within(a, strip ? it.w : Math.min(W * .9, it.w * 1.22), it.h); it.w = w; it.h = h; it.whole = true;
  if (!['rect', 'torn', 'stamp', undefined].includes(it.shape)) { it.shape = 'rect'; it.rad = 34; if (it.frame === 'pearl') { it.frame = 'print'; it.edge = '#F7EDE6'; } }
}
function glide(o) {
  const per = wants(o.style, 6, 'story') / 6, slides = enough(o.style, o.photos.length, per), b = build({ id: o.style, slides, size: 'story', seed: o.seed, title: o.title, sub: o.sub, photos: o.photos, grade: o.grade }), { beat } = o; b.items = b.items.filter(i => i.k !== 'text' || i.t?.trim()); const hold = beat * 4, D = beat * (slides > 24 ? 2 : o.style === 'dark' || o.style === 'cutout' ? 4 : 3), run = (slides - 1) * D, end = hold + run + beat * 2, dur = end + tail(o), dark = lum(b.bg.c) < 120, still = b.items.filter(i => i.lock || i.k === 'sheet'), live = b.items.filter(i => !still.includes(i));
  // The camera leans into every page and slows a little when it is centred on it.
  const cam = t => { const u = clamp((t - hold) / D, 0, slides - 1); return (u - Math.sin(u * Math.PI * 2) * .085) * W; }, base = new Map(), sprites = new Map();
  const snap = t => Math.round(t / (beat / 2)) * beat / 2, land = live.map((it, i) => it.x < W ? (it.role ? beat * .5 : snap(beat * .5 + i * beat * .28)) : Math.max(.1, snap(hold + (it.x - W * 1.02) / W * D + (i % 3) * beat * .25)));
  // Photos land in the order they were taken, and every frame takes the shape of its photo, so nothing is cut off.
  { const slots = live.map((it, i) => [it, land[i]]).filter(([it]) => it.k === 'photo').sort((a, b) => a[1] - b[1]).map(x => x[0]), used = slots.map(it => it.p).sort((a, b) => a - b); slots.forEach((it, i) => { it.p = used[i]; toShape(it, b.photos[it.p], o.style === 'roll'); }); }
  const page = (i, s, pic) => { const key = i + ':' + s; let c = base.get(key); if (!c) { c = document.createElement('canvas'); c.width = Math.ceil(W * s) + 3; c.height = Math.ceil(H * s) + 1; const g = c.getContext('2d'), w = c.width / s; g.setTransform(s, 0, 0, s, -i * W * s, 0); surface(g, b, i * W, w); for (const x of still) item(g, b, x, pic, s, i * W, w); /* a little wider than a page, so no gap can show between two */ base.set(key, c); if (base.size > 4) { const k = base.keys().next().value; base.get(k).width = 0; base.delete(k); } } return c; };
  const sprite = (it, i, s, pic) => { const img = it.k === 'photo' ? pic(b.photos[it.p], Math.max(it.w, it.h)) : 1, key = i + ':' + s, old = sprites.get(key); if (old && old.img === img) { sprites.delete(key); sprites.set(key, old); return old; } const box = it.k === 'text' ? textBox(it) : it, R = Math.max(box.w, box.h) * .5 * (it.frame === 'instant' ? 1.32 : it.k === 'text' ? 1.12 : 1.2) + 70, c = document.createElement('canvas'); c.width = c.height = Math.ceil(R * 2 * s); const g = c.getContext('2d'); g.setTransform(s, 0, 0, s, 0, 0); item(g, b, { ...it, x: R, y: R, r: 0, a: 1 }, () => img === 1 ? null : img, s); const r = { c, R, img }; sprites.set(key, r); let all = 0; for (const v of sprites.values()) all += v.c.width ** 2; for (const [k, v] of sprites) { if (all < 14e6 || sprites.size < 14) break; all -= v.c.width ** 2; v.c.width = 0; sprites.delete(k); } return r; };
  const seen = t => { const x = cam(t); return live.map((it, i) => i).filter(i => { const it = live[i], s = Math.max(it.w || 700, it.h || 300); return it.x + s > x - 60 && it.x - s < x + W + 60 && t >= land[i] - .05; }); };
  // The day shown is that of the photo nearest the middle of the screen.
  const shots = live.map((it, i) => [it, land[i]]).filter(([it]) => it.k === 'photo');
  return {
    dur, beat: o.bpm, board: b, now(t) { if (t < hold * .6 || t >= end) return null; const x = cam(t) + W / 2; let best = null, near = 1e9; for (const [it, l] of shots) { const d = Math.abs(it.x - x); if (l <= t && d < near) { near = d; best = b.photos[it.p]; } } return best && { p: best, e: 9, ink: dark ? '#FFFFFF' : '#3A1631' }; }, needs: t => t >= end ? [] : seen(t).filter(i => live[i].k === 'photo').map(i => ({ p: b.photos[live[i].p], px: Math.max(live[i].w, live[i].h) })), grade: b.grade,
    free() { for (const c of base.values()) c.width = 0; for (const s of sprites.values()) s.c.width = 0; base.clear(); sprites.clear(); },
    paint(g, t, pic, s = 1) {
      if (t >= end) { ending(g, o, t - end, 1, dark ? b.bg.c : mix(b.bg.c, '#ffffff', .2), dark ? '#FBEDE8' : '#3A1631', dark ? '#FF9EBD' : '#B3123F', 'Gloock'); return; } const x = cam(t), i = Math.floor(x / W); for (const j of [i, i + 1]) if (j >= 0 && j < slides) { const c = page(j, s, pic); g.drawImage(c, j * W - x, 0, c.width / s, c.height / s); }
      for (const n of seen(t)) { const it = live[n], e = t - land[n], k = pop(e / .5), a = clamp(e / .12, 0, 1); if (a <= 0) continue; const v = sprite(it, n, s, pic), big = it.k === 'photo', z = big ? 1.28 - .28 * out(e / .42) : k, sway = Math.sin(t * 1.3 + n) * (big ? .006 : .035); g.save(); g.globalAlpha = a * (it.a || 1); g.translate(it.x - x, it.y); g.rotate((it.r || 0) + sway + (1 - out(e / .5)) * (n % 2 ? .16 : -.16)); g.scale(z, z); g.drawImage(v.c, -v.R, -v.R, v.R * 2, v.R * 2); g.restore(); }
    } };
}

// ---- saving ----
const STOPPED = 'The video stopped halfway. Close other apps and try again.'; // an encoder that hangs says nothing by itself
const CODECS = [['avc1.640028', 1], ['avc1.4d0028', 1], ['avc1.42e028', 1], ['avc1.42e01f', 2 / 3]];
export async function canEncode() { if (!globalThis.VideoEncoder) return null; for (const [codec, k] of CODECS) { const c = { codec, width: W * k, height: H * k, bitrate: 9e6 * k, framerate: FPS, avc: { format: 'avc' }, latencyMode: 'quality' }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return { c, k }; } catch { /* next */ } } return null; }
const soundConfig = { codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 2, bitrate: 160000 };
export async function canSound() { try { return !!globalThis.AudioEncoder && (await AudioEncoder.isConfigSupported(soundConfig)).supported; } catch { return false; } }
/** Draws every frame, encodes it and returns an MP4. `load(needs)` must resolve once those pictures are ready. */
export async function record(f, { load, picture, sound, progress = () => {}, stopped = () => false, native }) {
  const plan = await canEncode(); if (!plan && native) return recordNative(f, { load, picture, sound, progress, stopped, native }); if (!plan) throw new Error('This device cannot make videos yet. Update it and try again.'); const cv = document.createElement('canvas'); cv.width = plan.c.width; cv.height = plan.c.height; const g = cv.getContext('2d', { alpha: false }), frames = Math.round(f.dur * FPS), video = { kind: 'video', scale: 90000, samples: [], w: cv.width, h: cv.height }; let bad = null;
  const enc = new VideoEncoder({ error: e => { bad = e; }, output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); video.samples.push({ data: d, dur: 90000 / FPS, key: c.type === 'key' }); if (m?.decoderConfig?.description && !video.config) { const x = m.decoderConfig.description; video.config = new Uint8Array(x.buffer ? x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) : x.slice(0)); } } }); enc.configure(plan.c);
  try {
    for (let i = 0; i < frames; i++) { if (stopped()) return null; if (bad) throw bad; const t = i / FPS; await load(f.needs(t)); g.setTransform(plan.k, 0, 0, plan.k, 0, 0); g.imageSmoothingQuality = 'high'; f.paint(g, t, picture, plan.k); const v = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(v, { keyFrame: i % 60 === 0 }); v.close(); for (const since = performance.now(); enc.encodeQueueSize > 3 && !bad;) { if (performance.now() - since > 30000) throw new Error(STOPPED); await new Promise(r => setTimeout(r, 1)); } if (i % 6 === 0) { progress(i / frames); await new Promise(r => setTimeout(r)); } }
    let t; await Promise.race([enc.flush(), new Promise((_, no) => { t = setTimeout(no, 60000, new Error(STOPPED)); })]).finally(() => clearTimeout(t)); if (bad) throw bad;
  } finally { if (enc.state !== 'closed') enc.close(); f.free?.(); cv.width = 0; }
  return mp4([video, ...await soundTrack(sound, native)]);
}
const soundTrack = async (sound, native) => { if (!sound) return []; if (await canSound()) return [await encodeSound(sound)]; if (!native) return []; const { config, samples } = await native.sound(sound); return [{ kind: 'audio', scale: 44100, rate: 44100, channels: 2, config, samples }]; };
/** The same film through the phone's own encoder, for phones whose web view has none. */
async function recordNative(f, { load, picture, sound, progress, stopped, native }) {
  const w = 720, h = 1280, k = w / W, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { alpha: false }), frames = Math.round(f.dur * FPS), enc = await native.video(w, h, FPS);
  try { for (let i = 0; i < frames; i++) { if (stopped()) { enc.drop(); return null; } const t = i / FPS; await load(f.needs(t)); g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingQuality = 'high'; f.paint(g, t, picture, k); await enc.frame(await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .93))); if (i % 6 === 0) progress(i / frames); } } catch (e) { enc.drop(); throw e; } finally { f.free?.(); }
  const video = { kind: 'video', scale: 90000, w, h, ...fromPhone(await enc.end(), 90000 / FPS) }; cv.width = 0; return mp4([video, ...await soundTrack(sound, native)]);
}
async function encodeSound(b) {
  const t = { kind: 'audio', scale: 44100, samples: [], rate: 44100, channels: 2 }; let bad; const enc = new AudioEncoder({ error: e => { bad = e; }, output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); t.samples.push({ data: d, dur: 1024 }); if (m?.decoderConfig?.description) { const x = m.decoderConfig.description; t.config = new Uint8Array(x.buffer ? x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) : x.slice(0)); } } }); enc.configure(soundConfig);
  const l = b.getChannelData(0), r = b.getChannelData(1), N = 44100; for (let i = 0; i < l.length; i += N) { const n = Math.min(N, l.length - i), d = new Float32Array(n * 2); d.set(l.subarray(i, i + n)); d.set(r.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: 44100, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 44100 * 1e6), data: d }); enc.encode(a); a.close(); } await enc.flush(); enc.close(); if (bad) throw bad; t.config ||= Uint8Array.of(0x12, 0x10); return t;
}
export { compose };
