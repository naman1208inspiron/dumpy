// Moving video in a vlog: playing in the preview, picture by picture in the file, its sound, and the person's voice.
import { write, perform, RATE } from './song.js';
const url = p => (window.filmOf || (id => '/phone/video?id=' + id))(p.id), pause = ms => new Promise(r => setTimeout(r, ms));
const once = (v, ok, ms) => new Promise((yes, no) => { const end = f => () => { clearTimeout(t); v.removeEventListener(ok, a); v.removeEventListener('error', b); f(); }, a = end(yes), b = end(() => no(new Error('This video could not be read'))), t = setTimeout(b, ms); v.addEventListener(ok, a); v.addEventListener('error', b); });
const fresh = (load = 'auto') => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = load; return v; }, shut = v => { v.pause(); v.removeAttribute('src'); v.load(); };
// An open 4K video can take 600 MB of graphics memory on a laptop, so the memory is looked at first where the app can tell.
let room = 9999, asked = -9e9; const memory = async () => { if (performance.now() - asked > 1000) { asked = performance.now(); try { const r = await fetch('/phone/room'); room = r.ok ? +await r.text() || 0 : 9999; } catch { room = 9999; } } return room; }, big = p => Math.max(p.w || 0, p.h || 0) > 1920, enough = async p => await memory() > (big(p) ? 2200 : 1200);
/** Finds out how long these videos are, one after the other. */
export async function lengths(list, stopped = () => false) { for (const p of list) { if (!p.video || p.long) continue; if (stopped()) return; const v = fresh('metadata'); try { const ok = once(v, 'loadedmetadata', 5000); v.src = url(p); await ok; if (Number.isFinite(v.duration)) p.long = v.duration; } catch { p.still = true; } p.long ||= 3; shut(v); } }
let worker, turn = 0; const jobs = new Map();
/** A new song for these shots: [left, right]. */
export function song(o) {
  if (worker === undefined) try { worker = new Worker(new URL('./songwork.js', import.meta.url), { type: 'module' }); worker.onmessage = e => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); j?.(e.data.m); }; worker.onerror = () => { worker = null; for (const j of jobs.values()) j(null); jobs.clear(); }; } catch { worker = null; }
  const here = () => perform(write(o), o); if (!worker) return Promise.resolve().then(here); const id = ++turn; return new Promise(ok => { jobs.set(id, ok); worker.postMessage({ id, o }); }).then(m => m || here());
}
const heard = new Map(), LIMIT = /Android|iPhone|iPad/.test(navigator.userAgent) ? 80e6 : 250e6; let ear; const decode = b => (ear ||= new OfflineAudioContext(2, 1, RATE)).decodeAudioData(b);
/** The sound of one piece of a video, or null: silent videos, and files too large to open at once. */
export function soundOf(p, from, secs) {
  const k = [p.id, from.toFixed(2), secs.toFixed(2)].join(); if (!heard.has(k)) heard.set(k, (async () => {
    if (p.still) return null; const stop = new AbortController(), r = await fetch(url(p), { signal: stop.signal }); if (!r.ok) return null; if (+r.headers.get('content-length') > LIMIT) { stop.abort(); return null; }
    const b = await decode(await r.arrayBuffer()), a = Math.round(from * RATE), z = Math.min(b.length, a + Math.round(secs * RATE)); return z - a < 500 ? null : [0, Math.min(1, b.numberOfChannels - 1)].map(c => b.getChannelData(c).slice(a, z));
  })().catch(() => null)); while (heard.size > 40) heard.delete(heard.keys().next().value); return heard.get(k);
}
/** The videos of one open vlog. */
export function reel() {
  let gone = false, shots = null; const slots = [0, 1].map(() => ({ v: null, key: '', c: null, ready: false }));
  const close = s => { if (s.v) shut(s.v); s.v = null; s.key = ''; s.ready = false; };
  async function open(s, key, p, at) { s.key = key; s.ready = false; if (p.still || !await enough(p) || gone || s.key !== key) return; s.v ||= fresh(); const v = s.v; v.onloadeddata = () => { if (s.key === key) s.ready = true; }; v.onerror = () => { p.still = s.key === key || p.still; }; v.src = url(p); v.currentTime = at; }
  /** The picture to show now, and the next video made ready. Null while there is none; then a still stands in. */
  function show(now, next, playing) {
    if (gone || shots) return null; const want = [now, next].filter(Boolean), free = () => slots.find(s => !want.some(w => w.key === s.key));
    for (const w of want) if (!slots.some(s => s.key === w.key)) { if (w === next && now && (big(w.p) || big(now.p))) continue; const s = free(); if (s) open(s, w.key, w.p, w.at); }
    for (const s of slots) if (s.v && s.key !== now?.key && !s.v.paused) s.v.pause(); if (!now) return null; const s = slots.find(s => s.key === now.key), v = s?.v; if (!s?.ready || !v || v.readyState < 2) return s?.last === now.key ? s.c : null;
    if (playing && v.paused) v.play().catch(() => {}); if (!playing && !v.paused) v.pause(); if (!v.seeking && Math.abs(v.currentTime - now.at) > (playing ? .3 : .06)) v.currentTime = now.at;
    const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)); if (s.last !== now.key) { s.c = document.createElement('canvas'); s.c.width = Math.round(v.videoWidth * k); s.c.height = Math.round(v.videoHeight * k); s.last = now.key; } if (!v.seeking || !s.drawn) { s.c.getContext('2d').drawImage(v, 0, 0, s.c.width, s.c.height); s.drawn = true; } return s.c;
  }
  // For the file a piece is played once and its pictures are kept as they pass; looking for each place would take far longer.
  async function shoot(p, from, secs) {
    const v = fresh(), out = []; let most = 0; try {
      const ready = once(v, 'loadeddata', 12000); v.src = url(p); await ready; if (from > .01) { const there = once(v, 'seeked', 8000); v.currentTime = from; await there; }
      const k = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k / 2) * 2; c.height = Math.round(v.videoHeight * k / 2) * 2; const g = c.getContext('2d'); const take = t => { g.drawImage(v, 0, 0, c.width, c.height); const x = { t }; x.job = new Promise(ok => c.toBlob(b => { x.blob = b; ok(); }, 'image/jpeg', .9)); out.push(x); };
      take(v.currentTime); if (v.requestVideoFrameCallback) await new Promise(ok => { let idle; const end = () => { clearTimeout(idle); ok(); }, wait = () => { clearTimeout(idle); idle = setTimeout(end, 4000); }, see = (_n, m) => { wait(); if (m.mediaTime > most + .025) { most = m.mediaTime; if (m.mediaTime > from + .01) take(m.mediaTime); } if (gone || !shots || m.mediaTime >= from + secs) return end(); v.requestVideoFrameCallback(see); }; most = from; v.onended = end; wait(); v.requestVideoFrameCallback(see); v.play().catch(end); });
      else for (let t = from + 1 / 15; t < from + secs && !gone; t += 1 / 15) { const there = once(v, 'seeked', 5000); v.currentTime = t; await there; take(v.currentTime); }
      v.pause(); await Promise.all(out.map(x => x.job)); c.width = 0;
    } catch { /* the still picture stands in */ } shut(v); return out.filter(x => x.blob);
  }
  let near = null; return { show, async begin() { slots.forEach(close); shots = new Map(); near = null; await pause(150); }, end() { near?.img?.close(); near = null; shots = null; },
    /** Has the picture of this moment ready for the film. `n`: { p, at, shot, from, secs }. */
    async load(n) { if (!shots || n.at === undefined) return; if (!shots.has(n.shot)) { shots.clear(); shots.set(n.shot, await enough(n.p) || slots.every(s => !s.v) && !big(n.p) ? await shoot(n.p, n.from, n.secs) : []); } const l = shots.get(n.shot); if (!l?.length) { near?.img?.close(); near = null; return; } let best = l[0]; for (const x of l) if (Math.abs(x.t - n.at) < Math.abs(best.t - n.at)) best = x; if (near?.x === best) return; const img = await createImageBitmap(best.blob); near?.img.close(); near = { x: best, img, shot: n.shot }; },
    picture: shot => near?.shot === shot ? near.img : null, free() { gone = true; slots.forEach(close); near?.img.close(); near = null; shots = null; } };
}
/** Records the person. Returns { stop() } whose promise gives the sound, or throws in words anyone understands. */
export async function listen() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('This device cannot record here.'); let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { throw new Error(e.name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone is not allowed. Turn it on for this app in your settings.'); }
  const r = new MediaRecorder(s), parts = [], done = new Promise(ok => { r.onstop = ok; }); r.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; const begun = new Promise(ok => { r.onstart = ok; setTimeout(ok, 600); }); r.start(); await begun;
  return { async stop() { if (r.state !== 'inactive') r.stop(); await done; s.getTracks().forEach(t => t.stop()); return mono(await new Blob(parts, { type: r.mimeType }).arrayBuffer()); } };
}
export async function mono(b) { const a = await decode(b), l = a.getChannelData(0), r = a.getChannelData(Math.min(1, a.numberOfChannels - 1)); return l.map((x, i) => (x + r[i]) / 2); }
