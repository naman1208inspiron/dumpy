// Pictures in memory, in the size and with the grade they are needed. Keeps within a budget so older phones do not run out.
import { source, onPhone, isApple, lite } from './source.js';
import { grade } from './art.js';
const kept = new Map(), SIZES = [320, 720, 1080, 1600, 1920], BUDGET = (lite ? 14 : /Android/.test(navigator.userAgent) ? 26 : isApple ? 26 : 90) * 1e6; let used = 0, clock = 0, needed = new Set();
const size = px => SIZES.find(s => s >= px * .92) || 1920, name = (p, s, look) => `${p.id}:${s}:${look}`;
function add(key, img) { const e = { img, n: img.width * img.height, at: ++clock }; kept.set(key, e); used += e.n; if (used > BUDGET) for (const [k, v] of [...kept].filter(([, v]) => v.img).sort((a, b) => a[1].at - b[1].at)) { if (used < BUDGET * .8) break; if (needed.has(k)) continue; if (v.at > clock - (lite ? 10 : 16)) break; kept.delete(k); used -= v.n; if (v.img.close) v.img.close(); else v.img.width = 0; } return e; }
const fetchOne = (key, job, look) => { const e = { at: ++clock }; e.job = job.then(b => { const g = grade(b, look); if (g !== b) b.close?.(); add(key, g); }, () => { kept.set(key, { bad: true, at: clock }); }); kept.set(key, e); return e.job; };
/** The best copy in memory now. If the right one is missing it is fetched and `again` is called when it is there. */
export function peek(p, px, look = 'none', again) { if (!p) return null; const s = size(px), e = kept.get(name(p, s, look)); if (e?.img) { e.at = ++clock; return e.img; } if (!e && again) fetchOne(name(p, s, look), source.photo(p, s), look).then(again); for (const x of [...SIZES].reverse()) { const v = kept.get(name(p, x, look)); if (v?.img) return v.img; } return null; }
// Small copies the phone already has. They stand in, in the preview, while a large one is on its way.
const minis = new Map();
export function tiny(p) { let e = minis.get(p.id); if (!e) { e = new Image(); e.src = source.url(p); minis.set(p.id, e); if (minis.size > 160) minis.delete(minis.keys().next().value); } return e.complete && e.naturalWidth ? e : null; }
/** Resolves once the right copies of all these are in memory: [{ p, px }]. They stay there until the next call, whatever the budget says. */
export const load = (list, look) => (needed = new Set(list.map(({ p, px }) => name(p, size(px), look)))) && Promise.all(list.map(({ p, px }) => { const k = name(p, size(px), look), e = kept.get(k); return e?.img || e?.bad ? null : e?.job || fetchOne(k, source.photo(p, size(px)), look); }));
// Moving pictures out of videos while a recap is being saved.
const clipKey = (p, at) => `${p.id}@${Math.round(at * 15)}`;
export async function loadClips(list, look) { if (source.frame) await Promise.all(list.filter(n => n.p.video && n.at !== undefined).map(async n => { const k = clipKey(n.p, n.at); needed.add(k); if (kept.has(k)) return; await fetchOne(k, source.frame(n.p, Math.round(n.at * 15) / 15, 1080), look); })); }
/** The same for the preview: smaller, and only what fits in memory. Returns the picture when it is there. */
export function glimpse(p, at, look) { if (at === undefined || !p.video || !source.frame) return null; const k = '~' + clipKey(p, at), e = kept.get(k); if (e?.img) { e.at = ++clock; return e.img; } if (!e) fetchOne(k, source.frame(p, Math.round(at * 15) / 15, 720), look); return null; }
export const clip = (p, at) => at === undefined || !p.video ? null : kept.get(clipKey(p, at))?.img || null;
