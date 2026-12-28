// Ten simple looks, as plain geometry. boards.js turns them into boards and draw.js draws them.
export const FORMATS = { story: { name: 'Story', W: 1080, H: 1920 }, post: { name: 'Post', W: 1080, H: 1350 }, square: { name: 'Square', W: 1080, H: 1080 } };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function random(seed) { let a = seed * 0x9E3779B1 | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** Cuts a length into parts with gaps between them: [start, size] each. */
function cut(from, length, weights, gap) { const sum = weights.reduce((a, b) => a + b, 0), room = length - gap * (weights.length - 1); let at = from; return weights.map(w => { const size = room * w / sum, r = [at, size]; at += size + gap; return r; }); }
/** Shares n photos over k rows as evenly as possible, the odd ones placed by chance. */
function share(n, k, R) { const c = Array(k).fill(Math.floor(n / k)), order = c.map((_, i) => [R(), i]).sort((a, b) => a[0] - b[0]); for (let i = 0; i < n % k; i++) c[order[i][1]]++; return c; }
const box = ([x, w], [y, h], o = {}) => ({ x: x + w / 2, y: y + h / 2, w, h, r: 0, shape: 'rect', rad: 0, ...o });
function mosaic(x, y, w, h, n, R, gap, rad) {
  const rows = clamp(Math.round(Math.sqrt(n * h / w * .95)), 1, n), counts = share(n, rows, R), ys = cut(y, h, counts.map(c => (c === 1 ? 1.25 : 1) * (.85 + R() * .35)), gap);
  return counts.flatMap((c, i) => cut(x, w, Array.from({ length: c }, () => .75 + R() * .6), gap).map(s => box(s, ys[i], { rad })));
}
const monthOf = photos => { const n = {}; for (const p of photos) { const d = new Date(p.t), k = d.getFullYear() * 12 + d.getMonth(); n[k] = (n[k] || 0) + 1; } const k = +Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return [Math.floor(k / 12), k % 12]; };
const letters = title => [...(String(title).normalize('NFC').match(/[\p{L}\p{N}]+/u) || ['ME'])[0].toUpperCase()].slice(0, 9);

const DRAW = {
  mosaic: ({ W, H, n, R, m, T }) => ({ cells: mosaic(m, m, W - 2 * m, H - 2 * m - T, n, R, W * .016, W * .028), title: { x: m, y: H - m - T * .82, w: W - 2 * m, h: T * .82 } }),
  scatter: ({ W, H, n, R, m, T, photos }) => {
    const top = m * 1.4, h = H - m * 3.4 - T, cols = clamp(Math.round(Math.sqrt(n * W / h)), 1, n), counts = share(n, Math.ceil(n / cols), R), ch = h / counts.length;
    return { free: true, cells: counts.flatMap((c, j) => Array.from({ length: c }, (_, i) => { const cw = W / c, s = Math.min(cw, ch, W * .62) * (n < 3 ? 1.12 : 1.26); return { x: cw * (i + .5) + (R() - .5) * cw * .2, y: top + ch * (j + .5) + (R() - .5) * ch * .16, w: s, h: s, fit: true, r: (R() - .5) * .42, shape: 'rect', rad: W * .02 }; })), title: { x: m, y: H - m - T * .8, w: W - 2 * m, h: T * .8 } };
  },
  columns: ({ W, H, n, R, m, T }) => {
    const c = Math.min(n, n <= 4 ? 2 : n <= 14 ? 3 : 4), g = W * .012, counts = share(n, c, R), lead = Math.max(1, Math.ceil(c / 2)), xs = cut(0, W, Array(c).fill(1), g);
    return { cells: counts.flatMap((k, i) => { const y0 = i < lead ? m + T : 0, drop = i > 0 && i < lead ? T * .35 : 0, y = y0 + drop; return cut(y, H - y, Array.from({ length: k }, () => .7 + R() * .7), g).map(s => box(xs[i], s)); }), title: { x: m, y: m, w: (c > 1 ? xs[lead - 1][0] + xs[lead - 1][1] : W) - m * 1.6, h: T * .8 } };
  },
  bands: ({ W, H, n, R, m, T }) => {
    const rows = clamp(Math.ceil(n / (n > 16 ? 3 : 1.7)), 1, 10), counts = share(n, rows, R), k = rows === 1 ? 1 : Math.max(1, Math.round(rows * .62)), ws = counts.map(c => (c === 1 ? 1.2 : 1) * (.7 + R() * .8)), total = H - T * 1.05, ys = cut(0, total, ws, 0), at = ys[k] ? ys[k][0] : total;
    return { cells: counts.flatMap((c, i) => cut(0, W, Array.from({ length: c }, () => .6 + R()), 0).map(s => box(s, [ys[i][0] + (i >= k ? T * 1.05 : 0), ys[i][1]]))), title: { x: m, y: at + T * .12, w: W - 2 * m, h: T * .8 } };
  },
  slant: ({ W, H, n, R, m, T }) => {
    const h = H - T * 1.2, rows = clamp(Math.round(Math.sqrt(n * h / W * .9)), 1, n), counts = share(n, rows, R), g = W * .014, sk = W * .13, ys = cut(0, h, counts.map(() => .8 + R() * .5), g);
    return { cells: counts.flatMap((c, i) => { const lean = i % 2 ? -sk : sk; return cut(0, W, Array.from({ length: c }, () => .8 + R() * .5), g).map(([x, w], j) => { const a = j ? x : -sk, b = j < c - 1 ? x + w : W + sk; return { ...box([a, b - a], ys[i]), shape: 'slant', lean: [j ? lean : 0, j < c - 1 ? lean : 0] }; }); }), title: { x: m, y: H - m - T * .8, w: W - 2 * m, h: T * .8 } };
  },
  orbit: ({ W, H, n, R, m, T }) => {
    const cy = (H - T) * .5 + m * .3, reach = Math.min(W * .5 - m, cy - m * .5, H - T - cy), big = n === 1 ? reach : reach * .54, turn = R() * TAU, one = Math.min(n - 1, 8), cells = [{ x: W / 2, y: cy, w: big * 2, h: big * 2, r: 0, shape: 'circle' }];
    const q = Math.min(reach * .2, Math.PI * reach * .77 / Math.max(one, 1) * .92); for (let i = 0; i < one; i++) { const a = turn + i / one * TAU; cells.push({ x: W / 2 + Math.cos(a) * reach * .77, y: cy + Math.sin(a) * reach * .77, w: q * 2, h: q * 2, r: 0, shape: 'circle' }); }
    const out = n - 1 - one, s = W * .115; for (let i = 0; i < out; i++) { const up = i % 2 === 0, k = Math.floor(i / 2), many = up ? Math.ceil(out / 2) : Math.floor(out / 2), a = (many === 1 ? 0 : (k / (many - 1) - .5) * 1.5) + (up ? -1 : 1) * Math.PI / 2, d = reach * 1.24; cells.push({ x: W / 2 + Math.cos(a) * d * 1.02, y: cy + Math.sin(a) * d, w: s * 2, h: s * 2, r: 0, shape: 'circle' }); }
    return { cells, title: { x: m, y: H - m - T * .72, w: W - 2 * m, h: T * .72, align: 'center' } };
  },
  ribbon: ({ W, H, n, R, m, T }) => {
    const s = W * clamp(1.75 / Math.sqrt(n), .24, .6), phase = R() * TAU, h = H - T - m * 2, turns = n < 4 ? .5 : H > W * 1.5 ? 1.4 : 1;
    return { free: true, cells: Array.from({ length: n }, (_, i) => { const t = n === 1 ? .5 : i / (n - 1), a = phase + t * TAU * turns; return { x: W / 2 + (n === 1 ? 0 : Math.sin(a) * (W / 2 - s * .5)), y: m + s * .55 + t * Math.max(0, h - s * 1.1), w: s, h: s, fit: true, r: n === 1 ? 0 : Math.cos(a) * .3, shape: 'rect', rad: W * .022 }; }), title: { x: m, y: H - m - T * .8, w: W - 2 * m, h: T * .8 } };
  },
  calendar: ({ W, H, n, R, m, T, photos }) => {
    const [y, mo] = monthOf(photos), first = (new Date(y, mo, 1).getDay() + 6) % 7, days = new Date(y, mo + 1, 0).getDate(), weeks = Math.ceil((first + days) / 7), g = W * .012, tall = H > W * 1.5, s = Math.min((W - 2 * m - 6 * g) / 7, (H - 2 * m - T - (tall ? W * .5 : W * .16)) / (weeks + .4) - g), left = (W - s * 7 - g * 6) / 2, top = m + T;
    const day = {}, rest = [], cells = Array(n), notes = 'MTWTFSS'.split('').map((t, i) => ({ t, x: left + i * (s + g) + s / 2, y: top + s * .18, size: s * .24, a: .55 }));
    photos.forEach((p, i) => { const d = new Date(p.t); if (d.getFullYear() === y && d.getMonth() === mo && !day[d.getDate()]) day[d.getDate()] = { i }; else rest.push(i); });
    for (let d = 1; d <= days; d++) { const k = first + d - 1, x = left + k % 7 * (s + g), yy = top + s * .4 + Math.floor(k / 7) * (s + g); if (day[d]) cells[day[d].i] = box([x, s], [yy, s], { rad: s * .2 }); else notes.push({ t: String(d), x: x + s / 2, y: yy + s / 2, size: s * .3, a: .38 }); }
    const under = top + s * .4 + weeks * (s + g) + g; if (rest.length) mosaic(left, under, W - 2 * left, H - m - under, rest.length, R, g, s * .2).forEach((c, k) => cells[rest[k]] = c);
    return { cells, notes, title: { x: left, y: m, w: W - 2 * left, h: T * .8 } };
  },
  letters: ({ W, H, n, R, m, T, title }) => {
    const ls = letters(title).slice(0, n), all = letters(title), per = H > W * 1.5 ? (all.length > 6 ? 3 : all.length > 3 ? 2 : 1) : all.length > 4 ? 3 : 2, rows = Math.ceil(all.length / per), g = W * .025, h = H - 2 * m - T * .55, ys = cut(m, h, Array(rows).fill(1), g);
    const where = i => { const j = Math.floor(i / per), c = j === rows - 1 ? all.length - j * per : per, xs = cut(m, W - 2 * m, Array(c).fill(1), g); return box(xs[i % per], ys[j]); };
    return { cells: ls.map((ch, i) => ({ ...where(i), shape: 'glyph', ch })), blanks: all.slice(ls.length).map((ch, i) => ({ ...where(ls.length + i), shape: 'glyph', ch })), title: { x: m, y: H - m - T * .4, w: W - 2 * m, h: T * .4, subOnly: true } };
  },
  window: ({ W, H, n, R, m, T }) => {
    const back = box([0, W], [0, H]); if (n === 1) return { cells: [back], onPhoto: true, title: { x: m, y: H - m - T * .8, w: W - 2 * m, h: T * .8 } };
    const p = W * .028, k = n - 1, rows = clamp(Math.round(Math.sqrt(k / 2.2)), 1, 5), th = Math.min(H * .62, rows * W * .27 + p * 2 + T * .95), tray = { x: m, y: H - m * 1.4 - th, w: W - 2 * m, h: th, rad: W * .06 };
    return { cells: [back, ...mosaic(m + p, tray.y + T * .95, tray.w - 2 * p, th - T * .95 - p, k, R, W * .014, W * .034)], tray, onPhoto: true, title: { x: m + p * 1.5, y: tray.y + p * 1.1, w: tray.w - 3 * p, h: T * .7 } };
  },
};
export const LOOKS = [['scatter', 'Scatter'], ['window', 'Window'], ['mosaic', 'Mosaic'], ['calendar', 'Calendar'], ['ribbon', 'Ribbon'], ['letters', 'Letters'], ['columns', 'Columns'], ['orbit', 'Orbit'], ['slant', 'Slant'], ['bands', 'Bands']].map(([id, name]) => ({ id, name }));
/** How many photos a look can show. */
export function capacity(d) {
  const { W, H } = FORMATS[d.format]; if (d.look === 'letters') return letters(d.title).length; if (d.look === 'orbit') return H > W * 1.5 ? 17 : 9; if (d.look === 'window') return 21;
  if (d.look === 'calendar') { if (!d.photos.length) return 0; const [y, m] = monthOf(d.photos), days = new Set(), extra = H > W * 1.5 ? 6 : H > W ? 3 : 2; let n = 0, rest = 0; for (const p of d.photos) { const t = new Date(p.t); if (t.getFullYear() === y && t.getMonth() === m && !days.has(t.getDate())) days.add(t.getDate()); else if (++rest > extra) break; n++; } return n; }
  return d.look === 'scatter' || d.look === 'ribbon' ? 24 : 30;
}
export function layout(d) {
  const { W, H } = FORMATS[d.format], photos = d.photos.slice(0, capacity(d)), n = photos.length, m = W * .05, T = W * .2; if (!n) return { W, H, cells: [], title: { x: m, y: H - m - T, w: W - 2 * m, h: T } };
  return { W, H, ...DRAW[d.look]({ W, H, n, R: random(d.seed), m, T, photos, title: d.title }) };
}
