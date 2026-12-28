import { useEffect, useMemo, useRef, useState } from 'react';
import { A } from './Gallery.jsx';
import { AROUND } from './scene.js';
import { Icon, MONTHS, calm, iso, parts, shortDay, thumb, Count } from './lib.jsx';

// The first seconds: the photos gather and the number of moments counts up, then the page takes over.
export function Opening({ items, onEnd }) {
  const ready = items.length > 11, end = useRef(onEnd); end.current = onEnd;
  useEffect(() => { const t = setTimeout(() => end.current(), calm() || !ready ? 0 : 3600), skip = () => end.current(true); addEventListener('pointerdown', skip); addEventListener('keydown', skip); return () => { clearTimeout(t); removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); }; }, [ready]);
  if (!ready || calm()) return null; const [y] = parts(items.at(-1)[A.at]), now = parts(items[0][A.at])[0];
  return <div className="opening" aria-hidden="true"><b><Count to={items.length} ms={1500} /></b><span>{y === now ? `moments from ${y}, all in one place` : `moments since ${y}, all in one place`}</span></div>;
}

// A cover should be seen at a small size: prefer light and colour over a dark frame.
const vivid = c => { if (!/^#[0-9a-f]{6}$/i.test(c || '')) return 0; const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), hi = Math.max(...v), lo = Math.min(...v); return Math.min(hi, 190) + (hi - lo) * .8 - Math.max(0, lo - 200) * 2; };
// Two round covers on the home page: this day in earlier years, and one full day that changes every morning.
export function Reels({ items, onOpen }) {
  const reels = useMemo(() => {
    const ok = items.filter(r => r[A.thumb] === 1 && !r[A.rough]), now = new Date(), md = iso(now).slice(4), days = new Map(), out = [];
    for (const r of ok) { const d = r[A.at].slice(0, 10); if (!days.has(d)) days.set(d, []); days.get(d).push(r); }
    const add = (title, note, list) => { const c = [...list.slice(0, 40)].sort((p, q) => vivid(q[A.color]) - vivid(p[A.color]))[0]; out.push({ title, note, list, cover: c[A.id] }); };
    const past = ok.filter(r => r[A.at].slice(4, 10) === md && +r[A.at].slice(0, 4) < now.getFullYear()); if (past.length) { const y = [...new Set(past.map(r => r[A.at].slice(0, 4)))]; add('On this day', y.length > 2 ? `${y.length} earlier years` : y.reverse().join(' and '), past); }
    // One of the fullest days that are at least a month old, and not the one above.
    const old = iso(new Date(+now - 30 * 864e5)), best = [...days].filter(([d, l]) => l.length > 5 && d < old && d.slice(4) !== md).sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? 1 : -1)).slice(0, 40);
    if (best.length) { const n = Math.floor((now - now.getTimezoneOffset() * 6e4) / 864e5), [d, l] = best[n * 7 % best.length]; add('A day to remember', shortDay(d), l); }
    return out;
  }, [items]);
  if (!reels.length) return null;
  const open = (e, r) => { const b = e.currentTarget.querySelector('i').getBoundingClientRect(); onOpen(r.list, r.list.at(-1)[A.id], { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, r: 0, round: true }); };
  return <nav className="reels" aria-label="Stories">{reels.map(r => <button key={r.title} onClick={e => open(e, r)}><i><img src={thumb(r.cover)} alt="" /></i><span><b>{r.title}</b><small>{r.note}</small></span></button>)}</nav>;
}

// Nothing but the globe: turn it, go inside, choose a year, open a photo.
export function Explore({ items, year, setYear, onClose, busy, full, within, gaze, globe }) {
  const [ui, setUi] = useState(true), t = useRef(), years = useMemo(() => [...new Set(items.map(r => r[A.at].slice(0, 4)))].sort().reverse().slice(0, 14), [items]), end = useRef(); end.current = onClose;
  const wake = () => { setUi(true); clearTimeout(t.current); t.current = setTimeout(() => setUi(false), 3200); };
  useEffect(() => {
    let was = false; if (full) document.documentElement.requestFullscreen?.().catch(() => {}); const fs = () => { if (document.fullscreenElement) was = true; else if (was) end.current(); };
    const k = e => { if (document.querySelector('.story')) return; wake(); if (e.key === 'Escape') return end.current(); const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d && !e.target.closest?.('.year-row')) { e.preventDefault(); globe.current?.nudge(...d); } };
    wake(); addEventListener('pointermove', wake); addEventListener('wheel', wake, { passive: true }); addEventListener('keydown', k); document.addEventListener('fullscreenchange', fs);
    return () => { clearTimeout(t.current); removeEventListener('pointermove', wake); removeEventListener('wheel', wake); removeEventListener('keydown', k); document.removeEventListener('fullscreenchange', fs); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);
  const [y, m, d] = gaze ? parts(gaze[A.at]) : [], line = items.filter(r => r[A.thumb] === 1 && (!year || r[A.at].startsWith(year))).length >= AROUND;
  return <div className="explore" data-ui={(ui && !busy) || undefined} data-in={within || undefined}>
    {within && !busy && <p className="gaze" aria-live="off" key={gaze ? `${y}${m}` : 0}>{gaze && <><b>{MONTHS[m - 1]} {y}</b><span>{d} {MONTHS[m - 1]}</span></>}</p>}
    <button className="btn" autoFocus onClick={onClose}>Back to Home<Icon n="close" s={18} /></button>
    <div className="explore-foot"><p>{within ? line ? 'You are inside. Scroll to walk around, from newest to oldest, or drag to look anywhere' : 'You are inside. Scroll to walk around, or drag to look anywhere' : 'Scroll to turn it a full circle and go inside, or drag it. Click a photo to open it'}</p>
      <div className="row"><button className="btn primary" onClick={() => globe.current?.inside(!within)}>{within ? 'Step outside' : 'Go inside'}</button>{years.length > 1 && <div className="year-row" role="radiogroup" aria-label="Year">{['', ...years].map(x => <button key={x} role="radio" aria-checked={year === x} onClick={() => setYear(x)}>{x || 'All years'}</button>)}</div>}</div></div></div>;
}
