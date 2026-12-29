// What was seen in a photo is kept, so every photo has to be looked at only once. Inside the Android app the phone does the
// looking and the keeping by itself (Ahead.java). Everywhere else it happens here and stays in the browser's own store.
import { features } from './pick.js';
import { source, onPhone } from './source.js';
const native = !!window.StrewnPhone?.measures, known = new Map(), key = p => `${p.id}@${p.t}`;
const pack = p => [p.faces || 0, p.f.mean, p.f.std, p.f.sharp, p.f.colour, ...p.f.hash, p.f.edges, p.f.white, p.f.sat, p.f.clipped, ...p.f.rgb].map(v => Math.round(v * 1e4) / 1e4);
const unpack = ([faces, mean, std, sharp, colour, a, b, edges, white, sat, clipped, ...rgb]) => ({ faces, f: { mean, std, sharp, colour, hash: [a, b], edges, white, sat, clipped, rgb } });
let opened; const db = () => opened ||= new Promise((ok, no) => { const q = indexedDB.open('looked', 1); q.onupgradeneeded = () => q.result.createObjectStore('at'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
/** Loads what is known so far. Another page of the app may have added to it, so it is asked for again each time. */
export async function recall() {
  if (!onPhone) return;
  try {
    if (native) { for (const l of (await (await fetch('/phone/measured')).text()).split('\n')) { const i = l.indexOf(','); if (i > 0) known.set(l.slice(0, i), l.slice(i + 1).split(',').map(Number)); } return; }
    const s = (await db()).transaction('at').objectStore('at'), get = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }), [k, v] = await Promise.all([get(s.getAllKeys()), get(s.getAll())]); k.forEach((x, i) => known.set(x, v[i]));
  } catch { /* everything is looked at again */ }
}
/** Fills in what is known about a photo. False when it has not been looked at yet. */
export function remembered(p) { const a = known.get(key(p)) || known.get(p.id); if (a) Object.assign(p, unpack(a)); return !!a; }
let line = [], timer = 0; async function put() { clearTimeout(timer); timer = 0; const l = line; line = []; try { const s = (await db()).transaction('at', 'readwrite').objectStore('at'); for (const [k, v] of l) s.put(v, k); } catch { /* only for this visit */ } }
const lens = document.createElement('canvas'), lg = lens.getContext('2d', { willReadFrequently: true });
export async function measure(p) {
  if (remembered(p)) return;
  if (native) { const r = await fetch('/phone/measure?id=' + p.id); if (!r.ok) throw new Error('Could not read this photo'); const a = (await r.text()).split(',').map(Number); known.set(p.id, a); Object.assign(p, unpack(a)); return; }
  const b = await source.look(p), k = 256 / Math.max(b.width, b.height), w = Math.max(16, Math.round(b.width * k)), h = Math.max(16, Math.round(b.height * k)); lens.width = w; lens.height = h; lg.drawImage(b, 0, 0, w, h); b.close?.(); p.f = features(lg.getImageData(0, 0, w, h).data, w, h);
  if (onPhone) { const a = pack(p); known.set(key(p), a); line.push([key(p), a]); if (line.length > 60) put(); else timer ||= setTimeout(put, 600); }
}
/** The same photos in an order in which any first part is spread evenly over all of them. */
export const spread = list => list.map((p, i) => [i * .6180339887 % 1, p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
