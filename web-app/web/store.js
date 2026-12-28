// The photos someone gave to Dumpy, kept by the browser on this device. Nothing here talks to a server.
import * as exif from 'exifr/dist/lite.esm.mjs';
import { fromCamera, fromFile, fromFilm, fromName, local } from './when.js';
const KINDS = ['rows', 'thumb', 'big', 'film', 'kv']; let opened;
const db = () => opened ||= new Promise((ok, no) => { const q = indexedDB.open('dumpy', 1); q.onupgradeneeded = () => { for (const k of KINDS) if (!q.result.objectStoreNames.contains(k)) q.result.createObjectStore(k); }; q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); q.result.onclose = () => { opened = null; }; ok(q.result); }; q.onerror = () => { opened = null; no(q.error); }; });
const done = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error || new Error('Could not keep this')); }), ask = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
export const kv = { get: async k => ask((await db()).transaction('kv').objectStore('kv').get(k)), set: async (k, v) => { const t = (await db()).transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); return done(t); } };

// Addresses of the pictures. They stay valid until the page closes, and the browser reads the picture itself only when it is shown.
const urls = { thumb: new Map(), big: new Map(), film: new Map() }, rows = new Map();
export const thumbOf = id => urls.thumb.get(id) || '', bigOf = id => urls.big.get(id) || thumbOf(id), viewOf = id => id?.[0] === 'v' ? urls.film.get(id) || '' : bigOf(id), rowOf = id => rows.get(id);
// A video out of a chosen folder is not copied: only the way to it is kept, which saves the space.
const real = async b => b?.getFile ? await b.getFile().catch(() => null) : b;
export const blobOf = async (id, kind = 'big') => real(await ask((await db()).transaction(kind).objectStore(kind).get(id)));
async function each(kind, use) { const t = (await db()).transaction(kind), [k, v] = await Promise.all([ask(t.objectStore(kind).getAllKeys()), ask(t.objectStore(kind).getAll())]); k.forEach((id, i) => use(id, v[i])); }
export async function open() {
  await Promise.all([each('rows', (id, r) => rows.set(id, r)), ...['thumb', 'big', 'film'].map(k => each(k, (id, b) => { if (!b.getFile) urls[k].set(id, URL.createObjectURL(b)); }))]);
  for (const id of rows.keys()) if (!urls.thumb.has(id)) rows.delete(id); return list();
}
/** Newest first. A row is { id, at, w, h, secs, name, size, color, undated, shot, lat, lon, key }. */
export const list = () => [...rows.values()].sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0);
export async function remove(ids) { const out = ids.map(i => rows.get(i)?.src).filter(Boolean); if (out.length) await kv.set('gone', [...new Set([...await kv.get('gone') || [], ...out])]).catch(() => {}); const t = (await db()).transaction(['rows', 'thumb', 'big', 'film'], 'readwrite'); for (const k of ['rows', 'thumb', 'big', 'film']) for (const id of ids) t.objectStore(k).delete(id); await done(t); for (const id of ids) { rows.delete(id); for (const m of Object.values(urls)) { const u = m.get(id); if (u) setTimeout(() => URL.revokeObjectURL(u), 3000); m.delete(id); } } }
async function keep(r, blobs) { try { await store(r, blobs); } catch (e) { if (e?.name === 'QuotaExceededError') throw e; throw Object.assign(new Error('Could not keep this'), { closed: true }); } }
async function store(r, blobs) { const t = (await db()).transaction(['rows', ...Object.keys(blobs)], 'readwrite'); t.objectStore('rows').put(r, r.id); for (const k in blobs) t.objectStore(k).put(blobs[k], r.id); await done(t); rows.set(r.id, r); for (const k in blobs) { const b = await real(blobs[k]); if (b) urls[k].set(r.id, URL.createObjectURL(b)); } }

// ---- taking photos in ----
const PHOTO = /\.(jpe?g|png|webp|heic|heif|avif|gif)$/i, FILM = /\.(mp4|mov|m4v|webm)$/i;
export const isFilm = f => f.type.startsWith('video/') || (!f.type && FILM.test(f.name)), usable = f => !/^\._|^\.DS/.test(f.name) && f.size > 0 && (/^(image\/(?!svg)|video\/)/.test(f.type) || PHOTO.test(f.name) || FILM.test(f.name));
const blobFrom = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not read this photo')), 'image/jpeg', q)), fit = (el, w, h, s) => { const k = Math.min(1, s / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); return c; };
const colour = c => { const o = document.createElement('canvas'); o.width = o.height = 1; const g = o.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 1, 1); return '#' + [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join(''); };
async function pictures(el, w, h) { if (!w || !h) throw new Error('Could not open this photo'); const c = fit(el, w, h, 1920), t = fit(c, c.width, c.height, 512), out = { big: await blobFrom(c, .87), thumb: await blobFrom(t, .8), color: colour(t) }; c.width = t.width = 0; return out; }
const image = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not open this photo')); i.src = url; });
const event = (v, name, ms) => new Promise((ok, no) => { const end = f => () => { clearTimeout(t); v.removeEventListener(name, a); v.removeEventListener('error', b); f(); }, a = end(ok), b = end(() => no(new Error('Could not open this video'))), t = setTimeout(b, ms); v.addEventListener(name, a); v.addEventListener('error', b); });
async function readFilm(url) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; try { const ready = event(v, 'loadeddata', 15000); v.src = url; v.load(); v.play().then(() => v.pause(), () => {}); await ready; v.pause(); const secs = Number.isFinite(v.duration) ? v.duration : 0, there = event(v, 'seeked', 8000); v.currentTime = Math.min(1, secs / 3); await there; return { ...await pictures(v, v.videoWidth, v.videoHeight), w: v.videoWidth, h: v.videoHeight, secs }; } finally { v.removeAttribute('src'); v.load(); } }
async function drawn(url) { const i = await within(image(url), 60000); return { ...await pictures(i, i.naturalWidth, i.naturalHeight), w: i.naturalWidth, h: i.naturalHeight, secs: 0 }; }
// A photo that is only in the cloud can take for ever to arrive. The others do not wait for it.
const within = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('Too slow'), { slow: true })), ms); })]).finally(() => clearTimeout(t)); };
const got = async (f, ms) => { try { return await within((isFilm(f) ? f.slice(0, 65536) : f).arrayBuffer(), ms); } catch (e) { throw Object.assign(e?.slow ? e : new Error('Could not read this file'), { away: true }); } };
// Each reader works in the background on one photo at a time. Without one, or if it fails, the page reads the photo itself.
const reader = () => {
  let w, off = typeof Worker === 'undefined' || typeof ImageDecoder === 'undefined'; const end = () => { w?.terminate(); w = null; };
  const go = (data, type, way) => within(new Promise((ok, no) => { w ||= new Worker(new URL('./reader.js', import.meta.url), { type: 'module' }); w.onmessage = e => e.data.bad ? no(new Error(e.data.bad)) : ok(e.data.out); w.onerror = () => { off = true; no(new Error('No reader')); }; w.postMessage({ data, type, way }, [data]); }), 60000);
  return { end, read: async (f, data, way) => { const plain = () => { const u = URL.createObjectURL(f); return drawn(u).finally(() => URL.revokeObjectURL(u)); }; if (off) return plain(); try { const r = await go(data, f.type, way); if (r) return r; off = true; } catch (e) { end(); if (e.slow) throw e; } return plain(); } };
};
async function details(head) { try { const r = await (exif.parse || exif.default.parse)(head, { tiff: true, exif: true, gps: true, reviveValues: false, translateValues: false }); return r || {}; } catch { return {}; } }
const place = r => { const dms = (v, ref) => { if (!v?.length) return null; const x = v[0] + (v[1] || 0) / 60 + (v[2] || 0) / 3600; return /[SW]/.test(ref) ? -x : x; }, lat = r.latitude ?? dms(r.GPSLatitude, r.GPSLatitudeRef), lon = r.longitude ?? dms(r.GPSLongitude, r.GPSLongitudeRef); return Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) ? { lat, lon } : {}; };
let last = 0; const fresh = film => (film ? 'v' : 'p') + (last = Math.max(last + 1, Date.now() * 4));

/** Takes files in, a few at a time. `tell` hears { done, all, added, same, failed, undated } after each one. */
export async function add(files, tell = () => {}, stopped = () => false) {
  const todo = [...files].filter(usable), known = new Set([...rows.values()].map(r => r.key)), s = { done: 0, all: todo.length, added: 0, same: 0, failed: 0, heic: 0, away: 0, undated: 0, full: false }; let misses = 0; const over = [], settled = f => { if (from.has(f)) over.push(srcOf(f)); }; tell({ ...s }); // not tried again at every start
  const one = async (f, eye, again) => {
    const film = isFilm(f), data = await got(f, again ? 30000 : misses > 3 ? 4000 : 15000); misses = 0; const x = film ? {} : await details(data.slice(0, 1 << 20)), at = fromCamera(x.DateTimeOriginal || x.CreateDate) || (film ? await fromFilm((a, b) => f.slice(a, b).arrayBuffer(), f.size) : null) || fromName(f.name) || fromFile(f.lastModified), key = [f.name, f.size, at || ''].join('|');
    if (known.has(key)) { s.same++; settled(f); return; } known.add(key); const url = film && URL.createObjectURL(f);
    try { const r = await (film ? readFilm(url) : eye.read(f, data, x.Orientation)); await keep({ id: fresh(film), at: at || local(f.lastModified || Date.now()), w: r.w, h: r.h, secs: r.secs, name: f.name, size: f.size, src: srcOf(f), color: r.color, undated: at ? 0 : 1, shot: !film && (/screen ?shot|simulator/i.test(f.name) || (/\.png$/i.test(f.name) && !x.DateTimeOriginal && r.h / r.w > 1.9)), ...place(x), key }, { thumb: r.thumb, big: r.big, ...(film && { film: from.get(f) || new Blob([f], { type: f.type || 'video/mp4' }) }) }); s.added++; if (!at) s.undated++; } catch (e) { known.delete(key); throw e; } finally { if (url) URL.revokeObjectURL(url); }
  };
  // Files that did not arrive are tried once more at the end. When several in a row stay away then, the rest is not waited for.
  const run = async (l, again) => { const late = []; let i = 0; const work = async () => { const eye = reader(); try { while (i < l.length && !stopped() && !s.full) { const f = l[i++]; try { if (again && misses > 3) throw Object.assign(new Error('Away'), { away: true }); await one(f, eye, again); } catch (e) { if (e?.closed && !s.added) throw e; /* a private window keeps nothing: say so at once */ if (e?.away) misses++; if (e?.away && !again) { late.push(f); continue; } if (e?.name === 'QuotaExceededError') s.full = true; else { s.failed++; if (e?.away) s.away++; else settled(f); if (/\.hei[cf]$/i.test(f.name) || /hei[cf]/.test(f.type)) s.heic++; } } s.done++; tell({ ...s }); } } finally { eye.end(); } }; await Promise.all(Array.from({ length: Math.min(l.length, hands) }, work)); return late; };
  const hands = navigator.maxTouchPoints > 1 ? navigator.deviceMemory >= 8 ? 2 : 1 : 3, late = await run(todo); if (late.length) { misses = 0; await run(late, true); } if (over.length) await kv.set('gone', [...new Set([...await kv.get('gone') || [], ...over])]).catch(() => {}); if (s.added) navigator.storage?.persist?.().catch(() => {}); return s;
}
// ---- whole folders ----
// Chrome and Edge can open a folder the person chose, and remember it. New photos are then found without choosing again.
const from = new WeakMap(), srcOf = f => `${f.name}|${f.size}|${f.lastModified}`; export const canFolder = typeof window !== 'undefined' && !!window.showDirectoryPicker;
export const folders = async () => (await kv.get('folders').catch(() => null)) || [];
export async function pickFolder() {
  const h = await window.showDirectoryPicker({ id: 'photos', startIn: 'pictures', mode: 'read' }), l = await folders(); for (const x of l) if (await x.isSameEntry(h).catch(() => false)) return x; await kv.set('folders', [...l, h]); return h;
}
/** Whether the folders may be read now. With `ask`, which needs a tap, the browser asks the person. */
export async function allowed(l, ask) { const out = []; for (const h of l) { let s = await h.queryPermission?.({ mode: 'read' }) ?? 'granted'; if (s === 'prompt' && ask) s = await h.requestPermission({ mode: 'read' }).catch(() => 'denied'); if (s === 'granted') out.push(h); } return out; }
/** Every photo and video in the folders that is not here yet, newest first. `again` leaves out what the person took out of Dumpy. */
export async function look(l, { again, tell = () => {}, stopped = () => false } = {}) {
  const have = new Set([...rows.values()].map(r => r.src)), gone = new Set(again ? await kv.get('gone').catch(() => null) || [] : []), out = []; let n = 0;
  const walk = async (h, deep) => { for await (const e of h.values()) { if (stopped()) return; if (e.name[0] === '.') continue; if (e.kind === 'directory') { if (deep < 6) await walk(e, deep + 1).catch(() => {}); continue; } if (!PHOTO.test(e.name) && !FILM.test(e.name)) continue; const f = await e.getFile().catch(() => null); if (!(++n % 25)) tell(n); if (!f || have.has(srcOf(f)) || gone.has(srcOf(f)) || !usable(f)) continue; from.set(f, e); out.push(f); } };
  for (const h of l) await walk(h, 0); return out.sort((a, b) => b.lastModified - a.lastModified);
}
/** Videos that are only linked can be played once their folder may be read. */
export async function link() { const l = []; await each('film', (id, b) => { if (b.getFile && !urls.film.has(id)) l.push([id, b]); }); for (const [id, h] of l) { const f = await real(h); if (f) urls.film.set(id, URL.createObjectURL(f)); } }
export const room = async () => { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, all: e.quota || 0 }; } catch { return { used: 0, all: 0 }; } };
