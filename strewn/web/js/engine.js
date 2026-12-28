// The shared engine: picking, carousels, pages and recap videos, for Strewn and for Dumpy. Import only this file from outside.
// It knows nothing about the app round it: no page elements, no storage, no phone. Pictures come through a callback:
//   picture(photo, px, at) -> something drawable about px pixels on its longer side, or null. Exports also accept a promise.
//   `at` is only given for videos: seconds from the start, for a moving frame. It may be ignored; then the still is used.
// Photos: { id, t, w, h, path, name, fav, video, faces?, f } where f = features(...). Plans take the `good` list that sift() returns.
import { choose, MONTHS } from './pick.js';
import { ALL, SIZES, build, wants } from './boards.js';
import { paintBoard, hitBoard, textBox } from './draw.js';
import { grade } from './art.js';
import { film, STYLES, plenty, record, canEncode, canSound, compose, W, H, FPS } from './film.js';
import { TRACKS } from './music.js';
export { features, hamming, reject, sift, choose, ranges, MONTHS } from './pick.js';
export { LOOKS, FORMATS, capacity, layout } from './looks.js';
export { SIZES } from './boards.js';
export { sizeOf, FONTS as TEXT_STYLES } from './draw.js';
export { STICKERS, GRADES, sticker } from './art.js';

// ---- fonts ----
/** Every font the designs use. Files are in strewn/web/fonts, licences in strewn/web/fonts/licenses. */
export const FONTS = [['Display', 'display.ttf', '200 800'], ['Text', 'text.ttf', '100 900'], ['Bodoni', 'bodoni.woff2'], ['BodoniI', 'bodoni-i.woff2', '700'], ['Gloock', 'gloock.woff2'], ['Script', 'script.woff2'], ['Reenie', 'reenie.woff2'], ['Elite', 'elite.woff2'], ['Bagel', 'bagel.woff2'], ['Shrik', 'shrik.woff2'], ['SixCaps', 'sixcaps.woff2'], ['VT', 'vt.woff2']].map(([family, file, weight = '400']) => ({ family, file, weight }));
let fonts; /** Loads them all; wait for this before the first plan or drawing. `url(file)` says where the host keeps a font file. */
export const loadFonts = url => fonts ||= Promise.all(FONTS.map(async f => { const x = new FontFace(f.family, `url("${url(f.file)}")`, { weight: f.weight }); await x.load(); document.fonts.add(x); })).catch(e => { fonts = null; throw e; });

// ---- pictures: the photo tone of a design is applied here, once per picture ----
const toned = new WeakMap(), usable = i => i && typeof i === 'object' && typeof i.then !== 'function' ? i : null;
function tone(img, look) { if (!usable(img)) return null; if (!look || look === 'none') return img; let m = toned.get(img); if (!m) toned.set(img, m = {}); return m[look] ||= grade(img, look); }
/** Holds what the frame being exported needs, and lets go of the rest. */
function holder(picture, look) {
  let held = new Map(); const key = n => `${n.p.id}:${Math.ceil(n.px / 360)}:${n.p.video && n.at !== undefined ? Math.round(n.at * 15) : ''}`;
  return { load: async list => { const next = new Map(); await Promise.all(list.map(async n => { const k = key(n); if (!next.has(k)) { next.set(k, held.get(k) || null); if (!next.get(k)) { let img = null; try { img = tone(await picture(n.p, n.px, n.p.video ? n.at : undefined), look); } catch { /* left out: a plain tile is drawn */ } next.set(k, img); } } })); held = next; }, get: (p, px, at) => held.get(key({ p, px, at })) || [...held].find(([k, v]) => v && k.startsWith(p.id + ':'))?.[1] || null };
}
const check = signal => { if (signal?.aborted) throw new DOMException('Stopped', 'AbortError'); };

// ---- carousels and single pages ----
/** [{ id, name, plain }]. Plain ones are single pages only. */
export const DESIGNS = ALL;
export const photosWanted = (design, pages = 1, size = 'post') => wants(design, pages, size);
/** One continuous board, `pages` wide. Items can be changed freely afterwards: { k, x, y, w, h, r, ... } in board pixels. */
export function planCarousel(photos, { design = 'silk', pages = 5, size = 'post', title = '', sub = '', seed = 1, tone: look, background } = {}) {
  const d = ALL.find(d => d.id === design); if (!d) throw new Error('Unknown design: ' + design); if (!photos.length) throw new Error('No photos'); if (d.plain) pages = 1; pages = Math.max(1, Math.min(20, Math.round(pages)));
  const b = build({ id: design, slides: pages, size, seed, title, sub, grade: look, tint: background, photos: choose(photos, wants(design, pages, size)) }, i => textBox(i).w); return Object.assign(b, { pages });
}
/** Draws the whole strip, or one page (from 0). The canvas should be plan.W * pages (or one page) by plan.H, times `scale`. */
export function drawCarousel(ctx, plan, picture, { page, scale = 1, x = page === undefined ? 0 : page * plan.W, w = page === undefined ? plan.W * plan.slides : plan.W, chosen = -1, mark, cuts = false } = {}) { paintBoard(ctx, plan, (p, px) => tone(picture(p, px), plan.grade), { x, w, scale, chosen, mark, cuts }); }
/** Index in plan.items of the thing at a point of the board, or -1. */
export const hitCarousel = hitBoard;
/** One finished picture per page, in order. */
export async function exportCarousel(plan, picture, { onProgress = () => {}, signal, type = 'image/jpeg', quality = .94 } = {}) {
  const out = [], hold = holder(picture, plan.grade), c = document.createElement('canvas'); c.width = plan.W; c.height = plan.H;
  try { for (let i = 0; i < plan.slides; i++) { check(signal); const x = i * plan.W; await hold.load(plan.items.filter(o => o.k === 'photo' && o.p != null && o.x + Math.hypot(o.w, o.h) * .8 > x && o.x - Math.hypot(o.w, o.h) * .8 < x + plan.W).map(o => ({ p: plan.photos[o.p], px: Math.max(o.w, o.h) * (o.ps || 1) }))); check(signal); paintBoard(c.getContext('2d'), plan, hold.get, { x }); const b = await new Promise(ok => c.toBlob(ok, type, quality)); if (!b) throw new Error('Could not make the picture'); out.push(b); onProgress((i + 1) / plan.slides); } } finally { c.width = 0; } return out;
}

// ---- recap videos ----
/** [{ id, name, music }] and { id: { name, bpm } }. All music is original and made on the device. */
export const RECAP_STYLES = STYLES.map(s => ({ id: s.id, name: s.name, music: s.track })), MUSIC = TRACKS;
/** kind: 'month' or 'year'. `stats` are the numbers on the last card; pass the real ones, since `photos` has already been sifted. */
export function planRecap(photos, { style = 'flash', kind = 'month', title, sub = '', music, seed = 1, stats } = {}) {
  const s = STYLES.find(s => s.id === style); if (!s) throw new Error('Unknown style: ' + style); if (!photos.length) throw new Error('No photos'); if (music && !TRACKS[music]) throw new Error('Unknown music: ' + music); const year = kind === 'year', track = music || s.track, last = new Date(Math.max(...photos.map(p => p.t))), used = choose(photos, plenty(style, year)).sort((a, b) => a.t - b.t);
  const f = film({ style, track, seed, year, photos: used, sub, title: title || (year ? String(last.getFullYear()) : MONTHS[last.getMonth()]), stats: stats || { photos: photos.filter(p => !p.video).length, videos: photos.filter(p => p.video).length, days: new Set(photos.map(p => new Date(p.t).toDateString())).size } });
  return { W, H, fps: FPS, duration: f.dur, style, kind, music: track, seed, photos: used, grade: f.grade, film: f };
}
/** Draws one moment. The picture fills the canvas width unless `scale` is given. */
export function drawRecap(ctx, plan, seconds, picture, { scale = ctx.canvas.width / plan.W } = {}) { ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.imageSmoothingQuality = 'high'; plan.film.paint(ctx, Math.max(0, Math.min(plan.duration - .001, seconds)), (p, px, at) => tone(picture(p, px, p.video ? at : undefined), plan.grade), scale); }
/** What will be on screen at a moment: [{ photo, px }]. Ask a second ahead to have pictures ready for a preview. */
export const recapNeeds = (plan, seconds) => plan.film.needs(Math.max(0, seconds)).map(n => ({ photo: n.p, px: n.px }));
/** The soundtrack as an AudioBuffer for previews; null for 'none'. */
export const recapMusic = plan => plan.music === 'none' ? Promise.resolve(null) : compose(plan.music, plan.duration, plan.seed);
/** { video, sound }: what this browser can put in a file by itself. */
export const recapSupport = async () => ({ video: !!await canEncode(), sound: await canSound() });
/** Frees drawing memory. Call it when a preview closes or changes size. */
export const releaseRecap = plan => plan.film.free?.();
/** An MP4. Where the browser has no sound encoder the video is silent (see recapSupport), and without a video encoder it throws. Stops with an AbortError. */
export async function exportRecap(plan, picture, { onProgress, signal, native } = {}) {
  check(signal); const hold = holder(picture, plan.grade), sound = await recapMusic(plan), blob = await record(plan.film, { load: hold.load, picture: hold.get, sound, native, progress: onProgress, stopped: () => !!signal?.aborted }); if (!blob) check(signal); return blob;
}
