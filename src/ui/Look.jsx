import { useEffect, useMemo, useRef, useState } from 'react';
import { A } from './Gallery.jsx';
import { ROOM, createScene } from './scene.js';
import { calm, thumb, view } from './lib.jsx';

// Colour lives in the light, not in the panels: every glow is a bright and a deep tone.
export const GLOWS = { jade: ['Jade', '#4FE0B0', '#0C7F6C'], orchid: ['Orchid', '#C99BFF', '#6B34D6'], rose: ['Rose', '#FF8FB4', '#A82B6B'], ember: ['Ember', '#FF9470', '#B8323F'], silver: ['Silver', '#E9E9EE', '#6F7079'] };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), hex = c => '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
// Any colour works: too dark a choice is lifted until it can be read on black.
export function glowOf(prefs) {
  if (prefs.glow === 'own' && /^#[0-9a-f]{6}$/i.test(prefs.own || '')) { let c = rgb(prefs.own); for (let i = 0; i < 20 && .2126 * c[0] ** 2.2 + .7152 * c[1] ** 2.2 + .0722 * c[2] ** 2.2 < .38; i++) c = c.map(v => v + (1 - v) * .1); return [hex(c), hex(rgb(prefs.own).map(v => v * .55 + .04))]; }
  return (GLOWS[prefs.glow] || GLOWS.jade).slice(1);
}
export function applyLook(prefs) {
  const d = document.documentElement, [a, b] = glowOf(prefs); d.dataset.theme = prefs.theme || 'dark'; d.dataset.motion = prefs.motion || 'on'; d.style.setProperty('--a', a); d.style.setProperty('--b', b);
}
export const pale = prefs => prefs.theme === 'light' || (prefs.theme === 'system' && !matchMedia('(prefers-color-scheme: dark)').matches);

const VIEW = { backup: { x: 0, y: .07, z: 7.3, fade: 1, dive: true }, explore: { x: 0, y: 0, z: 6.2, fade: 1, dive: true }, work: { x: -.3, y: .02, z: 6.8, fade: .3, field: .5 }, clean: { x: 0, y: -.1, z: 6.4, fade: .13, field: .3 }, albums: { x: 0, y: -.1, z: 6.4, fade: .16, field: .3 }, settings: { x: .45, y: 0, z: 7.4, fade: .5, field: 0 }, welcome: { x: .42, y: 0, z: 7.4, fade: 1 } };
// What the globe shows: the newest, a spread over all the years, and always some videos. Mixed the same way each time.
export function choose(items, year) {
  const ok = items.filter(r => r[A.thumb] === 1 && (!year || r[A.at].startsWith(year))), got = new Map(), take = (l, n) => { const m = Math.min(n, l.length); for (let i = 0; i < m; i++) { const r = l[Math.floor(i * l.length / m)]; got.set(r[A.id], r); } };
  take(ok.filter(r => r[A.video]), 22); take(ok.slice(0, 44), 44); take(ok, ROOM); return [...got.values()].slice(0, ROOM).map(r => ({ id: r[A.id], src: thumb(r[A.id]), at: Date.parse(r[A.at].slice(0, 19)) / 864e5 || 0, video: !!r[A.video], heavy: Math.max(r[A.w], r[A.h]) > 1920, k: Math.imul(+String(r[A.id]).replace(/\D/g, ''), 2654435761) >>> 0 })).sort((a, b) => a.k - b.k);
}
// Windows can take the graphics card away at any time (sleep, driver update, a game). Then the glow stays, the photos
// leave, and a new canvas tries again a little later: a lost canvas would paint the whole window white.
export function Scene(props) {
  const [life, setLife] = useState({ n: 0, up: true }), tries = useRef(0), timer = useRef(0); useEffect(() => () => clearTimeout(timer.current), []);
  const lost = () => { setLife(l => ({ ...l, up: false })); if (tries.current++ < 5) timer.current = setTimeout(() => setLife(l => ({ n: l.n + 1, up: true })), 4000 * 2 ** tries.current); };
  // Create needs the graphics memory for its own videos, so the globe is put away until the person comes back.
  const away = props.page === 'create', been = useRef(false); useEffect(() => { if (away) been.current = true; }, [away]);
  return life.up && !away ? <Tiles key={life.n} again={been.current} {...props} lost={lost} /> : null;
}
function Tiles({ items, page, prefs, arrivals, year, live, api, onOpen, onInside, onGaze, lost, again, views = VIEW, tune }) {
  const ref = useRef(), hint = useRef(), scene = useRef(null), sent = useRef(null), open = useRef(); open.current = { onOpen, onInside, onGaze };
  useEffect(() => {
    const c = ref.current; let s = null, over = false; const end = e => { e?.preventDefault(); if (!over) { over = true; open.current.onInside?.(false); lost(); } }; c.addEventListener('webglcontextlost', end);
    try { s = createScene(c, { onOpen: (...a) => open.current.onOpen?.(...a), onInside: v => open.current.onInside?.(v), onGaze: v => open.current.onGaze?.(v), onDoor: v => { const h = hint.current; if (h) { h.dataset.on = v > 0; h.style.setProperty('--k', v); } }, clip: view, ...tune }); } catch (e) { console.warn(e.message); } if (again) s?.skip(); scene.current = window.__scene = s; if (api) api.current = s; if (!s) end();
    return () => { over = true; c.removeEventListener('webglcontextlost', end); s?.close(); scene.current = null; if (api) api.current = null; };
  }, []);
  useEffect(() => { scene.current?.calm(calm()); }, [prefs.motion]);
  useEffect(() => { const [a, b] = glowOf(prefs); scene.current?.colors({ a: rgb(a), b: rgb(b), pale: pale(prefs) ? 1 : 0 }); }, [prefs.glow, prefs.own, prefs.theme]);
  useEffect(() => { const s = scene.current, v = views[page]; if (!s) return; if (v) s.look(v); s.run(!!v); }, [page]);
  // An open video takes hundreds of megabytes of graphics memory, so the globe only plays them while there is room.
  useEffect(() => { if (!window.vault || !views[page]) return; let on = true, t, was = false; const f = async () => { const left = await window.vault.call('room').then(r => r.value, () => 0); if (!on) return; was = left > (was ? 500 : 1000); scene.current?.films(was); t = setTimeout(f, 4000); }; scene.current?.films(false); f(); return () => { on = false; clearTimeout(t); }; }, [page]);
  const list = useMemo(() => prefs.reveal === 'off' ? [] : choose(items, year), [items, year, prefs.reveal]), key = list.map(x => x.id).join();
  useEffect(() => { const t = setTimeout(() => scene.current?.photos(list), scene.current?.frames ? 250 : 0); return () => clearTimeout(t); }, [key]);
  useEffect(() => { const it = arrivals[0]; if (it && it.src !== sent.current && prefs.reveal !== 'off') { sent.current = it.src; scene.current?.arrive(it.src, it.id); } }, [arrivals]);
  return <><canvas ref={ref} className="scene" data-on={!!views[page] || undefined} data-live={live || undefined} aria-hidden="true" /><p ref={hint} className="door" aria-hidden="true"><i />{window.vault || !navigator.maxTouchPoints ? 'Keep scrolling to go inside' : 'Keep spreading to go inside'}</p></>;
}

// The sign of the app, used on its icon and where no globe is in sight.
export const Mark = ({ s = 30, build }) => <svg className={build ? 'mark build' : 'mark'} width={s} height={s} viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="mk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--a)" /><stop offset="1" stopColor="var(--b)" /></linearGradient></defs><rect className="m1" x="3" y="3" width="7" height="26" rx="2.4" fill="currentColor" /><path className="m2" d="M14.4 3H16a13 13 0 0 1 0 26h-1.6A1.9 1.9 0 0 1 12.5 27.100v-3.200A1.900 1.900 0 0 1 14.400 22H16a6 6 0 0 0 0-12h-1.600A1.900 1.900 0 0 1 12.500 8.100V4.900A1.900 1.900 0 0 1 14.400 3z" fill="currentColor" opacity=".78" /><rect className="m3" x="11.500" y="11.700" width="8.600" height="8.600" rx="2" fill="url(#mk)" transform="rotate(-9 15.800 16)" /></svg>;
