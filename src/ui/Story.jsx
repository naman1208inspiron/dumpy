import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { A } from './Gallery.jsx';
import { Icon, MONTHS, calm, dateLabel, thumb, useDarkChrome, view } from './lib.jsx';

const PHOTO = 5000, EASE = 'cubic-bezier(.22,1,.28,1)';
const fit = r => { const W = innerWidth, H = innerHeight, k = Math.min(W / r, H); return { w: k * r, h: k }; };
// Where a photo sits before it opens and after it closes: a tile of the globe, or a gentle step back when that tile is out of sight.
const start = (s, f) => s ? { left: `${s.x - s.w / 2}px`, top: `${s.y - s.h / 2}px`, width: `${s.w}px`, height: `${s.h}px`, transform: `rotate(${s.r}rad)`, borderRadius: `${s.w * (s.round ? .5 : .07)}px` } : { left: `${(innerWidth - f.w * .8) / 2}px`, top: `${(innerHeight - f.h * .8) / 2}px`, width: `${f.w * .8}px`, height: `${f.h * .8}px`, opacity: 0, transform: 'none', borderRadius: '20px' };
const full = f => ({ left: `${(innerWidth - f.w) / 2}px`, top: `${(innerHeight - f.h) / 2}px`, width: `${f.w}px`, height: `${f.h}px`, transform: 'none', borderRadius: '0px' });

// The whole library as one line of stories, forward in time. A day is one story; very small days share one.
export function Story({ list, id, from, app, spot, onReady, onLeave, onClose, note, where = 'laptop' }) {
  useDarkChrome();
  const line = useMemo(() => list.filter(r => r[A.thumb] === 1).reverse(), []), parts = useMemo(() => { const g = []; let s = 0; for (let i = 1; i <= line.length; i++) if (i === line.length || i - s >= 30 || (i - s >= 5 && line[i][A.at].slice(0, 10) !== line[i - 1][A.at].slice(0, 10))) { g.push([s, i]); s = i; } return g; }, [line]);
  const [at, setAt] = useState(() => Math.max(0, line.findIndex(r => r[A.id] === id))), [paused, setPaused] = useState(false), [held, setHeld] = useState(false), [bad, setBad] = useState(false), [sharp, setSharp] = useState(false), [size, setSize] = useState(0), [open, setOpen] = useState(false), sound = app.prefs.sound === 'on';
  const it = line[at], video = !!it[A.video] && !bad, r = it[A.w] / it[A.h] || 1, f = useMemo(() => fit(r), [r, size]), [s, e] = parts.find(([a, b]) => at >= a && at < b), fav = !!(app.items.find(x => x[A.id] === it[A.id]) || it)[A.fav];
  const frame = useRef(), back = useRef(), bar = useRef(), vid = useRef(), gone = useRef(0), leaving = useRef(false), hold = useRef(null), stop = paused || held || !open || !!app.sharing;
  const over = useRef();
  // The line has two ends. Going on past the newest photo closes the story instead of starting again at the oldest one.
  const go = useCallback(d => { const n = at + d; if (n >= line.length) return over.current(); if (n >= 0) setAt(n); }, [at, line]);
  useEffect(() => { const x = () => setSize(n => n + 1); addEventListener('resize', x); return () => removeEventListener('resize', x); }, []);
  // Fly out of the globe.
  useLayoutEffect(() => {
    const ms = calm() ? 1 : 620, a = frame.current.animate([start(from, f), full(f)], { duration: ms, easing: EASE }); back.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms * .7, easing: 'ease-out' });
    a.onfinish = () => { setOpen(true); onReady?.(); };
  }, []);
  const close = useCallback(() => {
    if (leaving.current) return; leaving.current = true; onLeave?.(); const home = spot?.(line[at][A.id]) || null, ms = calm() ? 1 : 460; setOpen(false); vid.current?.pause(); back.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
    const a = frame.current.animate([full(f), start(home, f)], { duration: ms, easing: 'cubic-bezier(.4,0,.15,1)', fill: 'forwards' }); a.onfinish = onClose;
  }, [at, f, spot, onClose]);
  over.current = close;
  // One clock for photos; a video brings its own.
  useEffect(() => { gone.current = 0; setBad(false); setSharp(false); if (bar.current) bar.current.style.setProperty('--k', 0); for (const d of [1, 2]) { const n = line[at + d]; if (n && !n[A.video]) new Image().src = view(n[A.id]); } }, [at]);
  useEffect(() => {
    if (stop) { vid.current?.pause(); return; } vid.current?.play().catch(() => {}); let raf, last = performance.now();
    const tick = n => { const v = vid.current, dt = Math.min(100, n - last); last = n; let k; if (v) k = v.duration ? v.currentTime / v.duration : 0; else { if (sharp || bad || gone.current > 0) gone.current += dt; k = gone.current / PHOTO; } if (bar.current) bar.current.style.setProperty('--k', Math.min(1, k)); if (k >= 1 && !v) return go(1); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [stop, at, sharp, bad, go]);
  const act = useRef(); act.current = { close, go, pause: () => setPaused(p => !p), sound: () => app.setPrefs({ sound: sound ? 'off' : 'on' }), fav: () => app.favorite?.([it[A.id]], !fav) };
  useEffect(() => { const k = ev => { if (document.querySelector('dialog[open]')) return; const a = act.current, x = { Escape: a.close, ArrowRight: () => a.go(1), ArrowLeft: () => a.go(-1), ' ': a.pause, m: a.sound, f: a.fav }[ev.key]; if (x && !(ev.key === ' ' && ev.target.closest?.('button'))) { ev.preventDefault(); ev.stopImmediatePropagation(); x(); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, []);
  // Press and hold pauses; a short press moves on.
  const pull = useRef(null), down = ev => { if (ev.button) return; hold.current = performance.now(); pull.current = [ev.clientX, ev.clientY]; setHeld(true); }, up = d => ev => { ev.stopPropagation(); const h = hold.current; hold.current = null; setHeld(false); if (h && ev.pointerType === 'touch' && pull.current) { const x = ev.clientX - pull.current[0], y = ev.clientY - pull.current[1]; pull.current = null; if (y > 70 && y > Math.abs(x)) return close(); if (Math.abs(x) > 45) return go(x < 0 ? 1 : -1); } if (h && d && performance.now() - h < 260) go(d); };
  const src = view(it[A.id]), box = full(f);
  return <div className="story" role="dialog" aria-label={`Story, ${dateLabel(it[A.at], it[A.rough])}`} data-open={(open && !held) || undefined}>
    <div className="story-back" ref={back}><img key={it[A.id]} src={thumb(it[A.id])} alt="" /></div>
    <div className="story-frame" ref={frame} style={{ ...box, background: it[A.color] || '#000' }}><img src={thumb(it[A.id])} alt="" draggable="false" />
      {video ? <video key={src} ref={vid} src={src} poster={thumb(it[A.id])} muted={!sound} playsInline onEnded={() => go(1)} onError={() => { setBad(true); }} />
        : !it[A.video] && <img key={src} className="story-photo" src={src} alt={it[A.name]} draggable="false" data-on={sharp || undefined} data-stop={stop || undefined} onLoad={() => setSharp(true)} onError={() => setBad(true)} />}</div>
    <button className="story-side prev" aria-label="Previous" onPointerDown={down} onPointerUp={up(-1)} onPointerLeave={up(0)} onClick={ev => ev.detail === 0 && go(-1)} /><button className="story-side next" aria-label="Next" onPointerDown={down} onPointerUp={up(1)} onPointerLeave={up(0)} onClick={ev => ev.detail === 0 && go(1)} />
    <header className="story-top"><div className="story-head"><span className="grow" />
        {app.favorite && <button className="ib" aria-label="Favourite" aria-pressed={fav} title="Favourite (F)" onClick={act.current.fav}><Icon n="heart" fill={fav} /></button>}{app.share && <button className="ib" aria-label="Share" title="Share" onClick={() => app.share([it])}><Icon n="share" /></button>}{app.hide && <button className="ib" aria-label="Hide from the globe and stories" title="Hide from the globe, stories and videos" onClick={() => { app.hide([it[A.id]], true); go(1); }}><Icon n="eyeoff" /></button>}{!!it[A.video] && <button className="ib" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} title="Sound (M)" onClick={act.current.sound}><Icon n={sound ? 'sound' : 'mute'} /></button>}<button className="ib" aria-label={paused ? 'Play' : 'Pause'} title="Pause (Space)" onClick={act.current.pause}><Icon n={paused ? 'play' : 'pause'} /></button><button className="ib shut" autoFocus aria-label="Close" title="Close (Esc)" onClick={close}><Icon n="close" /></button></div>
      {bad && <p className="story-note">This video uses a format that can't play here. The original is safe on this {where}.</p>}</header>
    <footer className="story-foot"><p aria-live="polite">{it[A.rough] ? <span>{dateLabel(it[A.at], it[A.rough])}</span> : <><b>{+it[A.at].slice(8, 10)}</b><span>{MONTHS[+it[A.at].slice(5, 7) - 1]} {it[A.at].slice(0, 4)}<em>{dateLabel(it[A.at]).split(',')[0]}, {it[A.at].slice(11, 16)}</em></span></>}</p>{note?.(it)}
      <div className="story-strip"><div style={{ transform: `translateX(${-(at - s) * 50 - 34}px)` }}>{line.slice(s, e).map((x, i) => <button key={x[A.id]} ref={s + i === at ? bar : null} aria-label={`Photo ${i + 1} of ${e - s}`} aria-current={s + i === at || undefined} data-done={s + i < at || undefined} onClick={() => setAt(s + i)}><img src={thumb(x[A.id])} alt="" loading="lazy" /></button>)}</div></div></footer></div>;
}
