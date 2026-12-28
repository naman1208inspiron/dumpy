// The templates. Each one lays photos, paper and ornaments along a board that is `slides` pages wide.
// Rule for all of them: something crosses every cut, one photo leads each page, and there is room to breathe.
import { random, mix, clamp } from './art.js';
import { layout, LOOKS } from './looks.js';
import { CARDS } from './cards.js';
export const SIZES = { post: { name: 'Post', W: 1080, H: 1350 }, tall: { name: 'Tall', W: 1080, H: 1440 }, story: { name: 'Story', W: 1080, H: 1920 }, square: { name: 'Square', W: 1080, H: 1080 } };
const U = 1080;
function kit(o) {
  const items = [], R = random(o.seed), { H, n } = o, k = (H / 1350) ** .55, put = i => (items.push(i), i);
  return { ...o, R, k, items, TW: n * U, j: v => (R() - .5) * 2 * v,
    /** Photo: x in pages, y as a share of the height, w and h as shares of a page width. */
    P: (x, y, w, h, x2 = {}) => put({ k: 'photo', p: null, x: x * U, y: y * H, w: w * U * Math.min(k, 1.12), h: h * U * k, r: 0, shape: 'rect', frame: 'none', seed: 1 + Math.floor(R() * 999), ...x2 }),
    /** A soft shade over a photo, so words on it can be read: from y, h tall, darkest at the top ('down') or the bottom. */
    D: (y, h, c, a, to) => put({ k: 'shade', x: o.n * U / 2, y: (y + h / 2) * H, w: o.n * U, h: h * H, c, dark: a, to, lock: true }),
    A: (id, x, y, s, r = 0, c, x2 = {}) => put({ k: 'art', id, x: x * U, y: y * H, w: s * U, h: s * U, r, c, ...x2 }),
    X: (t, x, y, size, f, c, x2 = {}) => t && put({ k: 'text', t, x: x * U, y: y * H, size: size * U, font: f, c, r: 0, ...x2 }),
    S: (x, y, w, h, c, x2 = {}) => put({ k: 'sheet', x: x * U, y: y * H, w: w * U, h: h * U * k, c, r: 0, shape: 'torn', seed: 1 + Math.floor(R() * 999), ...x2 }),
    L: (kind, pts, w, c, x2 = {}) => put({ k: kind, pts: pts.map(([x, y]) => [x * U, y * H]), w: w * U, c, lock: true, ...x2 }) };
}
/** A wave through all pages for ribbons, film and thread. */
const wave = (n, f, step = .5) => { const p = []; for (let x = -.4; x <= n + .4 + 1e-6; x += step) p.push([x, f(x)]); return p; };
const lower = s => String(s || '').toLowerCase(), spaced = s => String(s || '');

export const TEMPLATES = [
  { id: 'silk', name: 'Silk', grade: 'soft', bg: { kind: 'paper', c: '#F4E4E6' }, make({ n, P, A, X, L, title, sub, j }) {
    const f = x => .5 + Math.sin(x * 2.05 + .7) * .33, red = '#A3203F'; L('ribbon', wave(n, f, .25), .105, red, { turn: .8 });
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.5, n === 1 ? .43 : .42, .6, .82, { shape: 'arch', hero: 1 }); X(lower(title), .5, .85, .25, 'Script', '#7A1730', { max: U * .9 }); X(sub, .5, .955, .027, 'Bodoni', '#7A1730'); if (n === 1) { P(.17, .74, .25, .32, { shape: 'circle', frame: 'paper' }); P(.85, .2, .22, .28, { shape: 'circle', frame: 'paper' }); } A('bow', .5, .082, .2, j(.06), [red, '#6E1029'], { shade: .5 }); }
      else if (i % 3 === 1) { P(i + .3, .33, .4, .5, { shape: 'rect', rad: 14, frame: 'paper', r: j(.05) }); P(i + .92, .64, .66, .58, { shape: 'arch', hero: 1 }); A('tulip', i + .27, .78, .27, -.2, ['#D9486F', '#5E7A58']); }
      else if (i % 3 === 2) { P(i + .62, .27, .36, .46, { shape: 'circle', frame: 'paper' }); P(i + .55, .75, .42, .4, { rad: 14, frame: 'paper', r: j(.06) }); A('bow', i + .36, .52, .22, -.15, [red, '#6E1029'], { shade: .5 }); }
      else { P(i + .5, .46, .74, .94, { rad: 18, hero: 1 }); A('bow', i + .5, .085, .2, .05, [red, '#6E1029'], { shade: .5 }); A('heartline', i + .13, .87, .1, -.2, [red]); }
    } } },
  { id: 'keepsake', name: 'Keepsake', grade: 'soft', bg: { kind: 'paper', c: '#E7DEE3' }, make({ n, P, A, X, S, L, title, sub, j, R }) {
    const inks = ['#C9A3B4', '#8C9A84', '#F6F1EE', '#B9A6CB']; for (let i = 0; i < Math.max(1, n - 1); i++) S(i + 1 + j(.08), i % 2 ? .24 : .76, .95, .5, inks[i % 4], { r: j(.07) }); L('thread', wave(n, x => .52 + Math.sin(x * 2.6) * .12), .0032, '#7D3050');
    for (let i = 0; i < n; i++) {
      if (i === 0) { S(.46, .4, .78, .9, '#FBF8F6', { r: -.03, lines: '#E9DDE4' }); P(.48, .37, .62, .74, { shape: 'torn', frame: 'paper', r: .035, hero: 1 }); A('plain', .47, .075, .3, -.05); X(title, .44, .8, .2, 'Reenie', '#3A2338', { r: -.05, max: U * .8 }); X(lower(sub), .44, .915, .032, 'Elite', '#7D3050', { r: -.03 }); A('leaf', .88, .82, .34, .5, ['#6F8568']); if (n === 1) P(.79, .62, .3, .34, { frame: 'instant', r: .12 }); }
      else if (i % 3 === 1) { P(i + .02, .3, .4, .5, { frame: 'instant', r: -.07 }); P(i + .6, .57, .5, .66, { shape: 'torn', sides: 'rb', frame: 'paper', r: .04, hero: 1 }); A('tape', i + .6, .3, .26, .07, ['#E3B7C6', '#FFFFFF']); A('heartline', i + .2, .74, .13, .15, ['#A83A5C']); }
      else if (i % 3 === 2) { P(i + .1, .7, .42, .36, { frame: 'print', r: .06 }); P(i + .6, .33, .56, .46, { frame: 'print', r: -.045, hero: 1 }); A('clip', i + .44, .14, .13, .12); P(i + .68, .76, .34, .4, { shape: 'torn', frame: 'paper', r: .08 }); A('daisy', i + .39, .52, .15, R(), ['#FFFFFF', '#E58A62']); }
      else { P(i + .5, .48, .76, .84, { shape: 'torn', frame: 'paper', r: -.02, hero: 1 }); A('tape', i + .22, .17, .26, -.6, ['#BFD0B6', '#FFFFFF']); A('tape', i + .79, .8, .26, -.55, ['#BFD0B6', '#FFFFFF']); A('heartline', i + .87, .12, .11, .2, ['#A83A5C']); }
    } } },
  { id: 'roll', name: 'Roll', grade: 'faded', bg: { kind: 'haze', c: '#120A10', tones: ['#5A1420', '#2A1138', '#7A2A1E', '#1B0E1A'] }, make({ n, P, A, X, L, title, sub }) {
    const f = x => (n === 1 ? .56 : .53) + Math.sin(x * 1.75 + .5) * .13, hi = .44; L('film', wave(n, f, .2), hi * 1.42, '#08060A', { hole: '#5b4a52' }); const step = .47;
    for (let x = -.12, i = 0; x < n + .2; x += step, i++) { const a = Math.atan2((f(x + .02) - f(x - .02)) * (n ? 1.25 : 1), .04); P(x, f(x), .43, hi, { r: a, shade: 0, rad: 8, hero: i === 1 ? 1 : 0 }); }
    X(spaced(title).toUpperCase(), .5, .15, .27, 'SixCaps', '#F4E9E2', { track: .04, max: U * .86 }); X(sub, .5, .945, .042, 'VT', '#FF7B8E');
    for (let i = 1; i < n; i++) X(`${String(i + 1).padStart(2, '0')}A`, i + .5, i % 2 ? .93 : .07, .046, 'VT', '#FF7B8E'); } },
  { id: 'cutout', name: 'Cutout', grade: 'warm', bg: { kind: 'paper', c: '#DCCDEE' }, make({ n, P, A, X, S, title, sub, j, R }) {
    const c = ['#E4533F', '#F5A8BF', '#6B7B3C', '#4A1B3E', '#F7EFE7']; for (let i = 0; i <= n; i++) { S(i + j(.1), i % 2 ? .22 : .82, .72, .56, c[i % 4], { shape: 'blob', shade: .5 }); if (i < n) S(i + .52, i % 2 ? .88 : .1, .36, .3, c[(i + 2) % 4], { shape: 'blob', shade: .5 }); }
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.5, .4, .7, .76, { shape: 'blob', hero: 1, seed: 11 }); X(title, .5, .8, .2, 'Shrik', '#4A1B3E', { max: U * .92, r: -.04 }); X(sub, .5, .92, .032, 'Text', '#4A1B3E'); if (n === 1) { P(.83, .66, .27, .3, { shape: 'flower', petals: 8 }); } A('daisy', .14, .16, .2, R(), ['#F7EFE7', '#E4533F']); }
      else if (i % 3 === 1) { P(i + .1, .5, .44, .54, { shape: 'arch' }); P(i + .67, .4, .5, .52, { shape: 'flower', petals: 9, hero: 1 }); A('sun', i + .72, .82, .2, R(), ['#E4533F']); }
      else if (i % 3 === 2) { P(i + .02, .26, .38, .4, { shape: 'circle' }); P(i + .56, .57, .62, .74, { shape: 'blob', seed: 31, hero: 1 }); A('butterfly', i + .82, .13, .2, .25, ['#F5A8BF', '#4A1B3E']); }
      else { P(i + .48, .47, .72, .84, { shape: 'arch', hero: 1 }); P(i + .02, .8, .34, .34, { shape: 'flower', petals: 7 }); A('daisy', i + .86, .2, .19, R(), ['#F7EFE7', '#E4533F']); }
    } } },
  { id: 'room', name: 'White room', grade: 'none', bg: { kind: 'plain', c: '#F6F4F3' }, make({ n, P, X, L, title, sub, ph }) {
    const ink = '#2A2024'; if (n > 1) L('thread', [[-.2, .885], [n + .2, .885]], .0016, '#CFC6C8'); let no = 1; const label = (x, y) => X(`no. ${no++}`, x, y, .024, 'Bodoni', ink, { a: .7 });
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.5, .4, .46, .6, { frame: 'mat', edge: '#2B2226', hero: 1 }); X(title, .5, n === 1 ? .8 : .79, .115, 'BodoniI', ink, { max: U * .84 }); X(sub, .5, .93, .026, 'Bodoni', ink); }
      else if (i % 4 === 1) { P(i + 1, .43, 1.16, .66, { hero: 1, shade: .5 }); label(i + .5, .77); if (i === n - 1) { P(i + .5, .43, .7, .66, { hero: 1, shade: .5 }).gone = 1; } }
      else if (i % 4 === 2) { P(i + .78, .3, .24, .3, { frame: 'mat', edge: '#B98F6B' }); P(i + .78, .68, .2, .2, { frame: 'mat', edge: '#2B2226' }); label(i + .78, .84); }
      else if (i % 4 === 3) { P(i + .5, .42, .52, .7, { hero: 1, shade: .6 }); label(i + .5, .77); }
      else { P(i + .28, .36, .3, .38, { frame: 'mat', edge: '#2B2226' }); P(i + .74, .5, .28, .5, { shade: .6 }); label(i + .28, .62); }
    } void ph; } },
  { id: 'dark', name: 'After dark', grade: 'flash', bg: { kind: 'velvet', c: '#0C060D', c2: '#3B1030' }, make({ n, P, A, X, L, title, sub, j }) {
    const pink = '#FF8DB4', word = spaced(title).toUpperCase(); if (n > 1) X(word, n / 2, .5, 1.05, 'SixCaps', '#F1246B', { a: .92, max: n * U * .98, track: Math.max(0, (n - 2) * .1), lock: true });
    L('thread', wave(n, x => .5 + Math.sin(x * 3.1) * .3 + Math.sin(x * 7.3) * .07, .16), .0045, pink);
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.52, .44, .66, .86, { hero: 1, r: -.035 }); X(n === 1 ? word : lower(title), n === 1 ? .5 : .46, n === 1 ? .84 : .81, n === 1 ? .42 : .24, n === 1 ? 'SixCaps' : 'Script', n === 1 ? pink : '#FFE3EC', { max: U * .88, track: n === 1 ? .03 : 0 }); X(sub, .5, .955, .04, 'VT', pink); A('butterfly', .84, .13, .24, .2, ['#B8A6CF'], { shade: .7 }); A('disco', .14, .15, .26, -.1, undefined, { shade: .6 }); if (n === 1) P(.8, .65, .26, .32, { r: .1 }); }
      else if (i % 3 === 1) { P(i + .02, .7, .42, .5, { r: .06 }); P(i + .62, .38, .56, .68, { hero: 1, r: .03 }); A('heartline', i + .66, .83, .15, .1, [pink]); }
      else if (i % 3 === 2) { P(i + .06, .24, .44, .36, { r: -.05 }); P(i + .5, .64, .6, .62, { hero: 1, r: -.02 }); A('butterfly', i + .8, .22, .27, .4, ['#D98FB0'], { shade: .7 }); }
      else { P(i + .5, .5, .8, .96, { hero: 1 }); P(i + .04, .82, .3, .36, { r: -.08 }); }
    } if (n > 1) X(word, n / 2, .5, 1.05, 'SixCaps', '#FFB3CD', { line: 8, max: n * U * .98, track: Math.max(0, (n - 2) * .1), lock: true }); } },
  { id: 'posted', name: 'Posted', grade: 'warm', bg: { kind: 'grid', c: '#DDE4DA', c2: '#C3CFC1' }, make({ n, P, A, X, S, L, title, sub, j }) {
    const f = x => .5 + Math.sin(x * 1.9 + 2) * .3, ink = '#2F4538'; L('thread', wave(n, f, .2), .005, '#C4523E', { dash: [26, 22] });
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.5, .39, .74, .6, { frame: 'print', r: -.03, hero: 1 }); X(title, .47, .745, .13, 'Elite', ink, { max: U * .82, r: -.02 }); X(sub, .47, .84, .03, 'Elite', '#C4523E', { r: -.02 }); A('postmark', .82, .68, .34, .12, [ink], { t: '24' }); P(.83, .17, .2, .25, { shape: 'stamp', frame: 'print', r: .08 }); A('plane', .14, .9, .19, -.2, ['#FFFFFF', ink]); if (n === 1) P(.8, .87, .26, .22, { frame: 'print', r: .05 }); }
      else if (i % 3 === 1) { P(i + .04, .34, .44, .54, { shape: 'stamp', frame: 'print', r: -.05 }); P(i + .64, .6, .56, .44, { frame: 'print', r: .04, hero: 1 }); S(i + .62, .24, .5, .2, '#C4523E', { shape: 'ticket', r: .03, edge: '#F0C9B8' }); X('no return', i + .62, .24, .06, 'Elite', '#FBEDE4', { r: .03 }); A('postmark', i + .3, .8, .32, -.1, [ink], { t: String(i + 1).padStart(2, '0') }); }
      else if (i % 3 === 2) { P(i + .08, .74, .54, .4, { frame: 'print', r: .03 }); P(i + .6, .34, .48, .62, { shape: 'stamp', frame: 'print', r: .03, hero: 1 }); A('shell', i + .78, .8, .18, .2); A('pin', i + .23, .55, .11, 0, ['#C4523E'], { shade: .4 }); }
      else { P(i + .52, .4, .78, .6, { frame: 'print', r: -.02, hero: 1 }); P(i + .2, .79, .28, .34, { shape: 'stamp', frame: 'print', r: -.08 }); P(i + .68, .82, .36, .26, { frame: 'print', r: .05 }); A('postmark', i + .86, .62, .3, .2, [ink], { t: String(i + 1).padStart(2, '0') }); }
    } } },
  { id: 'picnic', name: 'Picnic', grade: 'rose', bg: { kind: 'gingham', c: '#FBF1EF', c2: '#E98AA0' }, make({ n, P, A, X, S, title, sub, j }) {
    const red = '#C3213F'; for (let i = 0; i < n; i++) {
      if (i === 0) { P(.5, .4, .62, .74, { frame: 'lace', hero: 1, rad: 10 }); S(.5, .815, .84, .26, '#FFF9F6', { shape: 'scallop', shade: .7 }); X(title, .5, .8, .13, 'Bagel', red, { max: U * .7 }); X(sub, .5, .87, .028, 'Text', '#5C7A4C', { weight: 600 }); A('cherries', .14, .15, .25, -.15, undefined, { shade: .4 }); A('strawberry', .87, .64, .2, .25, undefined, { shade: .4 }); if (n === 1) P(.84, .19, .24, .26, { shape: 'heart', frame: 'paper' }); }
      else if (i % 3 === 1) { P(i + .03, .28, .42, .42, { frame: 'lace' }); P(i + .6, .62, .58, .62, { frame: 'lace', hero: 1, r: .02 }); A('daisy', i + .52, .2, .22, .3, ['#FFFFFF', '#F0944D'], { shade: .3 }); A('cherries', i + .13, .72, .22, .2, undefined, { shade: .4 }); }
      else if (i % 3 === 2) { P(i + .05, .74, .4, .4, { shape: 'heart', frame: 'paper' }); P(i + .58, .37, .58, .7, { frame: 'lace', hero: 1, r: -.03 }); A('lemon', i + .74, .82, .23, .2, undefined, { shade: .4 }); }
      else { P(i + .52, .48, .72, .86, { frame: 'lace', hero: 1 }); P(i + .01, .2, .3, .3, { frame: 'lace', shape: 'rect' }); A('strawberry', i + .87, .85, .24, -.2, undefined, { shade: .4 }); A('bow', i + .52, .085, .2, 0, [red, '#8E1B3C'], { shade: .4 }); }
    } } },
  { id: 'headline', name: 'Headline', grade: 'none', bg: { kind: 'paper', c: '#F3BFCB' }, make({ n, P, X, title, sub, items, H }) {
    const red = '#A90F2E', word = [...spaced(title)].slice(0, 14).join(''); if (n === 1) { X(word, .5, .17, .5, 'Gloock', red, { max: U * .94 }); P(.37, .5, .54, .72, { hero: 1 }); P(.76, .66, .36, .46, {}); P(.3, .86, .3, .24, {}); X(sub, .76, .9, .028, 'Text', red, { weight: 600 }); return; }
    const behind = [], front = []; for (let i = 0; i < n; i++) { const t = i % 4; if (t === 0) { behind.push([i + .52, .36, .56, .64, 1]); front.push([i + .98, .77, .4, .44]); } if (t === 1) { front.push([i + .62, .32, .5, .4, 1]); behind.push([i + .74, .8, .38, .4]); } if (t === 2) { behind.push([i + .4, .4, .52, .8, 1]); front.push([i + .92, .7, .4, .34]); } if (t === 3) { front.push([i + .56, .55, .5, .62, 1]); } }
    for (const [x, y, w, h, hero] of behind) P(x, y, w, h, { hero, shade: .4 }); X(word, n / 2, .54, H / U * 1.02, 'Gloock', red, { max: n * U * .97, lock: true }); for (const [x, y, w, h, hero] of front) if (x < n - .1) P(x, y, w, h, { hero, shade: .8 }); X(sub, .3, .93, .028, 'Text', red, { weight: 600 }); void items; } },
  { id: 'locket', name: 'Locket', grade: 'soft', bg: { kind: 'velvet', c: '#5B0F26', c2: '#8E2442' }, make({ n, P, A, X, L, title, sub, j }) {
    const cream = '#F7E6DF'; for (const [a, d, w] of [[.02, .2, .034], [.06, .34, .026]]) L('pearls', wave(n, x => a + d * Math.abs(Math.sin(x * Math.PI * .72 + .5)), .08), w, '#F6EEEA');
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.5, .47, .62, .78, { shape: 'circle', frame: 'pearl', hero: 1 }); X(lower(title), .5, .86, .25, 'Script', cream, { max: U * .9 }); X(sub, .5, .96, .026, 'Bodoni', cream); A('bow', .5, .125, .19, 0, ['#F2B9C6', '#C06A80'], { shade: .7 }); if (n === 1) { P(.17, .77, .24, .24, { shape: 'heart', frame: 'pearl' }); P(.86, .74, .2, .2, { shape: 'circle', frame: 'pearl' }); } }
      else if (i % 3 === 1) { P(i + .04, .7, .38, .36, { shape: 'heart', frame: 'pearl' }); P(i + .62, .56, .54, .68, { shape: 'arch', frame: 'pearl', hero: 1 }); }
      else if (i % 3 === 2) { P(i + .05, .54, .32, .4, { shape: 'circle', frame: 'pearl' }); P(i + .56, .62, .62, .58, { shape: 'heart', frame: 'pearl', hero: 1 }); A('bow', i + .56, .2, .22, .06, ['#F2B9C6', '#C06A80'], { shade: .7 }); A('wax', i + .16, .87, .17, .2, ['#2E0714'], { shade: .6 }); }
      else { P(i + .5, .56, .7, .86, { shape: 'circle', frame: 'pearl', hero: 1 }); A('tulip', i + .13, .82, .28, -.3, ['#F2B9C6', '#8FA37E']); }
    } } },
  { id: 'haze', name: 'Haze', grade: 'soft', bg: { kind: 'haze', c: '#E9C7D3', tones: null }, make({ n, P, A, X, title, sub }) {
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.5, .41, .64, .8, { rad: 44, hero: 1 }); X(title, .5, .8, .15, 'BodoniI', '#FFFFFF', { max: U * .86 }); X(sub, .5, .9, .029, 'Text', '#FFFFFF'); if (n === 1) P(.2, .68, .26, .32, { rad: 34 }); }
      else if (i % 3 === 1) { P(i + .06, .36, .46, .58, { rad: 38 }); P(i + .8, .62, .5, .56, { rad: 38, hero: 1 }); }
      else if (i % 3 === 2) { P(i + .42, .3, .48, .36, { rad: 38 }); P(i + 1, .68, .86, .58, { rad: 44, hero: 1 }); }
      else { P(i + .66, .28, .42, .4, { rad: 38 }); if (i === n - 1) P(i + .5, .72, .6, .5, { rad: 44, hero: 1 }); }
    } } },
  { id: 'diary', name: 'Dear diary', grade: 'warm', bg: { kind: 'grid', c: '#FCF8FA', c2: '#F1D3DE' }, make({ n, P, A, X, S, L, title, sub, j }) {
    const pen = '#3B2A44', pink = '#D7375F', notes = ['would do again', 'this one!!', 'core memory', 'ok but the light', 'no notes', 'ten out of ten', 'take me back']; L('thread', wave(n, x => .47 + Math.sin(x * 2.2 + 1) * .2 + Math.sin(x * 5) * .03, .2), .0035, fadeHex(pink));
    for (let i = 0; i < n; i++) {
      if (i === 0) { P(.52, .42, .56, .66, { frame: 'instant', r: -.045, hero: 1 }); A('tape', .52, .13, .28, .04, ['#F3B6C9', '#FFFFFF']); X(title, .46, .845, .22, 'Reenie', pen, { max: U * .86, r: -.04 }); A('swash', .47, .925, .42, -.03, [pink]); A('heartline', .87, .22, .15, .2, [pink]); X(lower(sub), .74, .965, .038, 'Reenie', pen); if (n === 1) P(.85, .7, .26, .28, { frame: 'print', r: .1 }); }
      else if (i % 3 === 1) { P(i + .03, .7, .42, .38, { frame: 'print', r: .05 }); P(i + .6, .38, .52, .62, { frame: 'instant', r: .035, hero: 1 }); A('clip', i + .42, .14, .13, -.1, ['#C98BA0']); X(notes[i % 7], i + .68, .83, .1, 'Reenie', pen, { r: -.04 }); A('arrow', i + .36, .84, .15, .3, [pen]); A('burst', i + .15, .2, .13, -.3, [pink]); }
      else if (i % 3 === 2) { S(i + .13, .3, .36, .36, '#F8C9D6', { shape: 'rect', r: -.05, shade: .8 }); X(notes[(i + 2) % 7].replace(' ', '\n'), i + .15, .3, .1, 'Reenie', pen, { r: -.05, lh: .85 }); P(i + .66, .32, .48, .38, { frame: 'print', r: -.03 }); P(i + .4, .75, .56, .46, { frame: 'print', r: .025, hero: 1 }); A('plain', i + .62, .145, .24, -.06); A('sun', i + .87, .55, .16, .2, ['#EF7C52']); }
      else { P(i + .5, .47, .7, .8, { frame: 'instant', r: -.02, hero: 1 }); A('tape', i + .5, .1, .28, -.04, ['#C9D8BE', '#FFFFFF']); A('scribble', i + .84, .85, .2, .1, [pink]); A('daisy', i + .1, .87, .16, .4, ['#F6B4C6', '#EF7C52']); }
    } } },
];
function fadeHex(c) { return mix(c, '#ffffff', .35); }

/** Tones for backgrounds that take their colour from the photos: distinct, and never muddy. */
function tones(photos) { const t = photos.map(p => p?.f?.rgb).filter(Boolean).map(c => { const m = (c[0] + c[1] + c[2]) / 3, v = c.map(x => clamp(m + (x - m) * 2.1, 0, 255)), l = .299 * v[0] + .587 * v[1] + .114 * v[2], k = 168 / Math.max(30, l); return '#' + v.map(x => Math.round(clamp(x * k, 40, 246)).toString(16).padStart(2, '0')).join(''); }); const base = ['#F4B2C6', '#CBB4F0', '#F7C4AC', '#E99ABF', '#B9C7EE']; return base.map((b, i) => t.length ? mix(b, t[i % t.length], .34) : b); }
/** Gives each place the best fitting photo: leading places choose first, wide places prefer wide photos, and time order is roughly kept. */
export function seat(slots, photos) {
  const free = photos.map((p, i) => i), asp = p => p.w && p.h ? p.w / p.h : 1, order = [...slots.keys()].sort((a, b) => slots[a].x - slots[b].x), rank = new Map(order.map((s, i) => [s, i / Math.max(1, slots.length - 1)]));
  for (const s of [...slots.keys()].sort((a, b) => (slots[b].hero || 0) - (slots[a].hero || 0) || slots[a].x - slots[b].x)) { if (!free.length) { slots[s].p = null; continue; } let best = 0, top = -1e9; const want = slots[s].w / slots[s].h; free.forEach((i, f) => { const v = -Math.abs(Math.log(asp(photos[i]) / want)) * 1.5 - Math.abs(i / Math.max(1, photos.length - 1) - rank.get(s)) * .8 + (slots[s].hero ? .35 * (photos[i].s || 0) : 0); if (v > top) { top = v; best = f; } }); slots[s].p = free.splice(best, 1)[0]; }
}
/** The simple looks, turned into boards so the same editor works on them. */
function fromLook(id, o) {
  const d = { look: id, format: o.size === 'tall' ? 'post' : o.size, seed: o.seed, title: o.title, sub: o.sub, photos: o.photos, adjust: {} }, L = layout(d), ink = '#FFFFFF', items = []; const stretch = o.H / L.H;
  L.cells.forEach((c, i) => { const p = o.photos[i], a = c.fit && p?.w ? clamp(p.w / p.h, .72, 1.38) : 1; items.push({ k: 'photo', p: i, x: c.x, y: c.y * stretch, w: c.w * (a < 1 ? a : 1), h: c.h * (a > 1 ? 1 / a : 1) * (L.free || c.shape === 'circle' ? 1 : stretch), r: c.r, shape: c.shape, ch: c.ch, lean: c.lean, rad: c.rad, frame: 'none', shade: L.free ? 1 : 0 }); if (!i && L.tray) items.push({ k: 'tray', x: L.tray.x + L.tray.w / 2, y: (L.tray.y + L.tray.h / 2) * stretch, w: L.tray.w, h: L.tray.h * stretch, rad: L.tray.rad, lock: true }); });
  for (const c of L.blanks || []) items.push({ k: 'photo', p: null, ...c, y: c.y * stretch, h: c.h * stretch, frame: 'none', edge: '#55505A', lock: true }); for (const t of L.notes || []) items.push({ k: 'text', t: t.t, x: t.x, y: t.y * stretch, size: t.size, font: 'Text', c: ink, a: t.a, lock: true, r: 0 });
  const t = L.title, mid = t.align === 'center', size = Math.min(t.h * .66, U * .13), y = t.y * stretch; if (!t.subOnly && o.title) items.push({ k: 'text', role: 'title', t: o.title, x: t.x + t.w / 2, y: y + t.h * .36, size, font: 'Display', c: ink, r: 0, max: t.w, align: mid ? 'center' : 'left', box: t.w }); if (o.sub) items.push({ k: 'text', role: 'sub', t: o.sub, x: t.x + t.w / 2, y: y + t.h * (t.subOnly ? .7 : .86), size: U * .031, font: 'Text', c: ink, a: .75, r: 0, align: mid ? 'center' : 'left', box: t.w });
  return { items, bg: { kind: 'plain', c: '#000000' } };
}
const MADE = [...TEMPLATES, ...CARDS];
export const ALL = [...CARDS.map(t => ({ id: t.id, name: t.name, group: t.group, plain: true })), ...TEMPLATES.map(t => ({ id: t.id, name: t.name })), ...LOOKS.map(l => ({ ...l, plain: true }))];
const raw = o => { const t = MADE.find(t => t.id === o.id), q = kit(o); t.make(q); for (const i of q.items) if (i.full) { i.y = o.H / 2; i.h = o.H * 1.01; i.w = U * 1.02; i.shade = 0; } else if (i.band) { i.y = (i.band[0] + i.band[1]) / 2 * o.H; i.h = (i.band[1] - i.band[0]) * o.H; i.w = U * 1.02; i.shade = 0; } const end = o.n * U; if (o.n > 1 && o.id !== 'roll') for (const i of q.items) if (i.k === 'photo' && i.x > end - U * .3 && i.x < end + U * .04 && i.x + i.w / 2 > end + U * .03) i.x = end - U * .07 - i.w / 2; const keep = q.items.filter(i => !i.gone), words = i => i.k === 'text' && !i.lock && !i.under; return { t, items: [...keep.filter(i => !words(i)), ...keep.filter(words)] }; };
/** How many photos a template would like for this many slides. */
export function wants(id, slides, size) { if (!MADE.some(t => t.id === id)) return 14; return raw({ id, n: slides, H: SIZES[size].H, seed: 1, title: 'Title', sub: 'Small', ph: 99 }).items.filter(i => i.k === 'photo').length; }
/** Builds a board. `o`: id, slides, size, seed, title, sub, photos, tint (another background colour). `measure(textItem)` gives a width for left aligned text. */
export function build(o, measure = () => 0) {
  const { W, H } = SIZES[o.size]; let items, bg, grade = 'none'; if (MADE.some(t => t.id === o.id)) {
    const r = raw({ id: o.id, n: o.slides, H, seed: o.seed, title: o.title, sub: o.sub, ph: o.photos.length }); items = r.items; bg = { ...r.t.bg }; grade = r.t.grade; if (o.id === 'haze') bg.tones = tones(o.photos.slice(0, 9)); const slots = items.filter(i => i.k === 'photo'); seat(slots, o.photos); items = items.filter(i => i.k !== 'photo' || i.p != null);
    for (const i of items) if (i.k === 'text') { if (i.t === o.title || lower(i.t) === lower(o.title)) i.role = 'title'; else if (lower(i.t) === lower(o.sub)) i.role = 'sub'; }
  } else { const r = fromLook(o.id, { ...o, W, H }); items = r.items; bg = r.bg; for (const i of items) if (i.box) { if (i.align === 'left') i.x = i.x - i.box / 2 + Math.min(i.box, measure(i)) / 2; delete i.box; } }
  if (o.tint) bg = { ...bg, c: o.tint }; return { ...o, W, H, bg, items, grade: o.grade || grade };
}
