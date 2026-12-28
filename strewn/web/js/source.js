// Where photos come from and where finished files go. The Android app and a browser offer the same functions.
import { takenAt } from './exif.js';
const bridge = window.StrewnPhone; export const onPhone = !!bridge;
export const isApple = !onPhone && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** Phones with little memory, and any phone after Android had to close the page once. */
export const lite = onPhone && /Android/.test(navigator.userAgent) && (new URLSearchParams(location.search).has('lite') || navigator.deviceMemory <= 4);

// ---- Android app: asks the app for its photo index and for pictures ----
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error('Could not read this photo'); return r; }, picture = async u => createImageBitmap(await (await get(u)).blob());
const Phone = {
  access: () => bridge.access(), ask: () => call('ask'), settings: () => bridge.settings(), opened: () => bridge.opened(), reminding: () => bridge.reminding(), remind: on => call('remind', on), awake: on => bridge.awake(on),
  async list(from, to) { return (await (await get(`/phone/list?from=${from}&to=${to}`)).json()).map(([id, t, w, h, path, name, fav, film]) => ({ id, t, w, h, path, name, fav: !!fav, video: id[0] === 'v', film: !!film })); },
  async look(p) { const r = await get(`/phone/thumb?id=${p.id}&s=256&faces=1`); p.faces = +r.headers.get('X-Faces') || 0; return createImageBitmap(await r.blob()); },
  url: p => `/phone/thumb?id=${p.id}&s=256`, photo: (p, s) => picture(`/phone/photo?id=${p.id}&s=${s}`),
  /** One picture out of a video, `at` seconds from its start. */
  frame: (p, at, s) => picture(`/phone/frame?id=${p.id}&at=${Math.round(at * 1000)}&s=${s}`),
};
// ---- iPhone and any browser: the person hands over files with the system's own picker ----
const element = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not open this photo')); i.src = url; });
async function shrink(file, s) { const url = URL.createObjectURL(file); try { const i = await element(url), k = Math.min(1, s / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return { c, w: i.naturalWidth, h: i.naturalHeight }; } finally { URL.revokeObjectURL(url); } }
let count = 0; const Files = {
  async fromFiles(files) { const out = []; for (const f of files) { if (!f.type.startsWith('image/') && !/\.(jpe?g|png|heic|webp)$/i.test(f.name)) continue; const t = takenAt(await f.slice(0, 262144).arrayBuffer()) || f.lastModified || Date.now(); out.push({ id: 'f' + ++count, t, w: 0, h: 0, path: '', name: f.name, file: f }); } return out; },
  async look(p) { const r = await shrink(p.file, 256); p.w = r.w; p.h = r.h; p.small = await new Promise(ok => r.c.toBlob(b => ok(URL.createObjectURL(b)), 'image/jpeg', .8)); return r.c; },
  url: p => p.small, async photo(p, s) { return (await shrink(p.file, s)).c; },
};
export const source = onPhone ? Phone : Files;

// ---- answers from the Android app arrive here ----
const waiting = new Map(); let turn = 0; window.phoneAnswer = (id, ok, value) => { const w = waiting.get(id); waiting.delete(id); if (w) ok ? w[0](value) : w[1](new Error(value)); };
function call(what, ...args) { return new Promise((ok, no) => { const id = ++turn; waiting.set(id, [ok, no]); bridge[what](id, ...args); }); }
const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(new Error('Could not prepare the file')); r.readAsDataURL(blob); }), PART = 3 * 262144;
/** Hands a file to the app in parts, because a video is too big for one message. Returns the app's number for it. */
async function upload(blob, name, type, i = 0) { const id = +await call('begin', name, type, i); try { for (let p = 0; p < blob.size; p += PART) await call('add', id, await base64(blob.slice(p, p + PART))); } catch (e) { bridge.drop(id); throw e; } return id; }
/** files: [{ blob, name }]. The first slide is saved last, so the gallery, which shows the newest first, has them in order. */
async function store(files, sharing) { const kept = []; for (let i = files.length - 1; i >= 0; i--) { const id = await upload(files[i].blob, files[i].name, files[i].blob.type, i); try { kept[i] = await call('finish', id); } catch (e) { bridge.drop(id); throw e; } } if (sharing) await call('share', JSON.stringify(kept), files[0].blob.type); return 'saved'; }
const asFiles = files => files.map(f => new File([f.blob], f.name, { type: f.blob.type }));
/** Returns 'saved', 'downloaded', or 'show' when the person has to save it from the page themselves. */
export async function save(files) { if (onPhone) return store(files, false); if (isApple) return 'show'; for (const f of asFiles(files)) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); await new Promise(r => setTimeout(r, 180)); } return 'downloaded'; }
export async function share(files) { if (onPhone) return store(files, true); const list = asFiles(files); if (!navigator.canShare?.({ files: list })) return 'show'; try { await navigator.share({ files: list }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; throw e; } }

// ---- the phone's own encoders, for web views that lack them ----
async function packets(id) { const d = new Uint8Array(await (await get(`/phone/encoded?id=${id}`)).arrayBuffer()), v = new DataView(d.buffer), out = []; for (let p = 0; p < d.length;) { const n = v.getUint32(p + 1); out.push([d[p], d.slice(p + 5, p + 5 + n)]); p += 5 + n; } bridge.drop(id); return out; }
if (onPhone) Phone.native = {
  async sound(b) { const l = b.getChannelData(0), r = b.getChannelData(1), pcm = new Int16Array(l.length * 2), c = x => Math.max(-1, Math.min(1, x)) * 32767; for (let i = 0; i < l.length; i++) { pcm[i * 2] = c(l[i]); pcm[i * 2 + 1] = c(r[i]); } const id = await upload(new Blob([pcm]), 'sound', 'audio/raw'); try { await call('sound', id); } catch (e) { bridge.drop(id); throw e; } const got = await packets(id); return { config: got.find(p => !p[0])[1], samples: got.filter(p => p[0]).map(p => ({ data: p[1], dur: 1024 })) }; },
  async video(w, h, fps) { const id = +await call('video', w, h, fps); return { frame: async blob => call('frame', id, await base64(blob)), end: async () => { await call('ended', id); return packets(id); }, drop: () => bridge.drop(id) }; },
};
