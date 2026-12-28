import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { A } from '../../src/ui/Gallery.jsx';
import { Dialog, Icon, calm, clock, dayLabel, size, thumb, view } from '../../src/ui/lib.jsx';
import { act } from './native.js';

const EASE = 'cubic-bezier(.22,1,.28,1)', clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// A photo opened from the grid. It stays until the person leaves it: a swipe goes to its neighbour in that same grid,
// two fingers or a double tap come closer, pulling it down closes it.
export function Viewer({ list, id, from, note, only, away, pick, hidden, onHide, onBin, onAt, onClose }) {
  const [at, setAt] = useState(() => Math.max(0, list.findIndex(r => r[A.id] === id))), [bare, setBare] = useState(false), [ask, setAsk] = useState(false), [, setTurn] = useState(0), n = Math.min(at, list.length - 1), it = list[n];
  const root = useRef(), track = useRef(), back = useRef(), zoom = useRef({ k: 1, x: 0, y: 0 }), touch = useRef(new Map()), g = useRef(null), busy = useRef(false), taps = useRef(0);
  const inner = () => track.current?.querySelector('[data-now] .v-in'), put = smooth => { const e = inner(), z = zoom.current; if (e) { e.style.transition = smooth ? `transform .28s ${EASE}` : 'none'; e.style.transform = `translate(${z.x}px,${z.y}px) scale(${z.k})`; } };
  const slide = (x, y, ms = 0) => { const t = track.current; t.style.transition = ms ? `transform ${ms}ms ${EASE}` : 'none'; t.style.transform = `translate(${x}px,${y}px) scale(${y > 0 ? 1 - Math.min(.3, y / innerHeight * .5) : 1})`; back.current.style.transition = ms ? `opacity ${ms}ms` : 'none'; back.current.style.opacity = 1 - clamp(y / innerHeight * 1.6, 0, .85); };
  useLayoutEffect(() => { zoom.current = { k: 1, x: 0, y: 0 }; if (track.current) slide(0, 0); put(); busy.current = false; }, [n, it?.[A.id]]);
  useLayoutEffect(() => { if (calm() || !from) return; const k = Math.max(from.w / innerWidth, .1); track.current.animate([{ transform: `translate(${from.x - innerWidth / 2}px,${from.y - innerHeight / 2}px) scale(${k})`, opacity: .6 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: EASE }); back.current.animate([{ opacity: 0 }, { opacity: 1 }], 260); }, []);
  const close = useCallback(() => { if (calm()) return onClose(); root.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190, fill: 'forwards' }).onfinish = onClose; }, [onClose]);
  useEffect(() => { if (!it) onClose(); else onAt?.(it[A.id]); }, [it]);
  const go = d => { if (busy.current) return; if (!list[n + d]) return slide(0, 0, 220); busy.current = true; slide(-d * innerWidth, 0, 240); setTimeout(() => setAt(n + d), calm() ? 0 : 235); };
  useEffect(() => { const k = e => { if (ask) return; const f = { Escape: close, ArrowRight: () => go(1), ArrowLeft: () => go(-1) }[e.key]; if (f) { e.stopImmediatePropagation(); f(); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); });
  const hold = z => { const mx = Math.max(0, innerWidth * (z.k - 1) / 2), my = Math.max(0, innerHeight * (z.k - 1) / 2); return { k: z.k, x: clamp(z.x, -mx, mx), y: clamp(z.y, -my, my) }; }, two = () => { const [a, b] = [...touch.current.values()]; return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - innerWidth / 2, y: (a[1] + b[1]) / 2 - innerHeight / 2 }; };
  const down = e => { if (busy.current || e.target.closest('button,input')) return; e.currentTarget.setPointerCapture(e.pointerId); touch.current.set(e.pointerId, [e.clientX, e.clientY]); if (touch.current.size === 2 && !it[A.video]) g.current = { pinch: two(), z: { ...zoom.current } }; else if (touch.current.size === 1) g.current = { x: e.clientX, y: e.clientY, t: performance.now(), axis: null, z: { ...zoom.current }, dx: 0, dy: 0 }; };
  const move = e => {
    if (!touch.current.has(e.pointerId) || !g.current) return; touch.current.set(e.pointerId, [e.clientX, e.clientY]); const q = g.current;
    if (q.pinch) { if (touch.current.size < 2) return; const p = two(), k = clamp(q.z.k * p.d / q.pinch.d, .8, 6), r = k / q.z.k; zoom.current = { k, x: p.x - (q.pinch.x - q.z.x) * r, y: p.y - (q.pinch.y - q.z.y) * r }; return put(); }
    q.dx = e.clientX - q.x; q.dy = e.clientY - q.y; if (zoom.current.k > 1.02) { q.axis = 'pan'; zoom.current = hold({ k: q.z.k, x: q.z.x + q.dx, y: q.z.y + q.dy }); return put(); }
    if (!q.axis && Math.hypot(q.dx, q.dy) > 9) q.axis = Math.abs(q.dx) > Math.abs(q.dy) ? 'x' : 'y'; if (q.axis === 'x') slide(list[n - Math.sign(q.dx)] ? q.dx : q.dx * .3, 0); else if (q.axis === 'y') slide(q.dx * .5, Math.max(0, q.dy));
  };
  const up = e => {
    if (!touch.current.delete(e.pointerId)) return; const q = g.current; if (!q) return; if (q.pinch) { if (touch.current.size) return; g.current = null; zoom.current = zoom.current.k < 1.05 ? { k: 1, x: 0, y: 0 } : hold(zoom.current); return put(true); } g.current = null;
    const fast = performance.now() - q.t < 260; if (q.axis === 'x') return Math.abs(q.dx) > innerWidth * .24 || (fast && Math.abs(q.dx) > 34) ? go(-Math.sign(q.dx)) : slide(0, 0, 220); if (q.axis === 'y') return q.dy > 110 || (fast && q.dy > 50) ? close() : slide(0, 0, 220); if (q.axis || e.type !== 'pointerup') return;
    if (taps.current) { clearTimeout(taps.current); taps.current = 0; if (it[A.video]) return; const z = zoom.current, x = e.clientX - innerWidth / 2, y = e.clientY - innerHeight / 2; zoom.current = z.k > 1.02 ? { k: 1, x: 0, y: 0 } : hold({ k: 2.6, x: -x * 1.6, y: -y * 1.6 }); put(true); } else taps.current = setTimeout(() => { taps.current = 0; setBare(b => !b); }, 230);
  };
  if (!it) return null; const off = hidden.has(it[A.id]);
  return <div className="viewer" ref={root} role="dialog" aria-label={`${it[A.video] ? 'Video' : 'Photo'}, ${dayLabel(it[A.at])}`} data-bare={bare || undefined}><div className="v-back" ref={back} />
    <div className="v-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><div className="v-track" ref={track}>{[-1, 0, 1].map(d => { const r = list[n + d]; return r && <div className="v-slide" key={r[A.id]} data-now={!d || undefined} style={{ left: `${d * 100}%` }}><div className="v-in">{r[A.video] ? <Film r={r} now={!d} /> : <Still r={r} now={!d} />}</div></div>; })}</div></div>
    <header><button className="glass round" aria-label="Close" onClick={close}><Icon n="left" s={21} /></button><p><b>{dayLabel(it[A.at]).replace(/ \d{4}$/, '')}</b><span>{it[A.at].slice(0, 4)}, {it[A.at].slice(11, 16)}, {size(it[A.size])}</span></p></header>
    <footer>{note?.(it)}{pick ? <div><button className="v-pick" aria-pressed={pick.on(it[A.id])} onClick={() => { pick.flip(it[A.id]); setTurn(x => x + 1); }}><Icon n={pick.on(it[A.id]) ? 'trash' : 'check'} s={20} />{pick.on(it[A.id]) ? pick.yes : pick.no}<em>{pick.on(it[A.id]) ? 'Keep it' : 'Delete it'}</em></button></div> : onBin && <div><button onClick={() => act('send', it[A.id])}><Icon n="share" s={22} />Share</button><button aria-pressed={off} onClick={() => onHide(it[A.id], !off)}><Icon n={off ? 'eye' : 'eyeoff'} s={22} />{off ? 'Show again' : 'Hide'}</button><button onClick={() => setAsk(true)}><Icon n="trash" s={22} />{away ? 'Take out' : 'Delete'}</button></div>}</footer>
    {ask && <Dialog title={`${away ? 'Take out' : 'Delete'} this ${it[A.video] ? 'video' : 'photo'}?`} onClose={() => setAsk(false)}><p>{away || 'It goes to this phone’s bin, where Android keeps it for 30 days.'}</p>{only?.(it) && <p className="warn">{only(it)}</p>}<div className="dialog-actions"><button className="btn" onClick={() => setAsk(false)}>Keep it</button><button className="btn danger" onClick={() => { setAsk(false); onBin([it[A.id]]); }}>{away ? 'Take out' : 'Delete'}</button></div></Dialog>}
  </div>;
}
function Still({ r, now }) { const [ok, set] = useState(false); return <><img src={thumb(r[A.id])} alt="" draggable="false" /><img src={now || ok ? view(r[A.id]) : undefined} alt={r[A.name]} draggable="false" style={{ opacity: ok ? 1 : 0 }} onLoad={() => set(true)} /></>; }
function Film({ r, now }) {
  const v = useRef(), [on, setOn] = useState(false), [t, setT] = useState(0), [started, start] = useState(false), long = r[A.dur] || 1; useEffect(() => { if (!now) { start(false); setOn(false); setT(0); } }, [now]);
  const play = () => { if (!started) return start(true); if (v.current.paused) v.current.play(); else v.current.pause(); };
  return <><img src={thumb(r[A.id])} alt="" draggable="false" />{now && started && <video ref={v} src={view(r[A.id])} autoPlay playsInline onPlay={() => setOn(true)} onPause={() => setOn(false)} onTimeUpdate={e => setT(e.currentTarget.currentTime)} />}{now && <button className="v-play" data-on={on || undefined} aria-label={on ? 'Pause' : 'Play'} onClick={play}><Icon n={on ? 'pause' : 'play'} s={34} fill={!on} /></button>}{now && started && <label className="v-time"><span>{clock(t)}</span><input type="range" aria-label="Position" min="0" max={long} step=".1" value={Math.min(t, long)} onChange={e => { v.current.currentTime = +e.target.value; setT(+e.target.value); }} /><span>{clock(long)}</span></label>}</>;
}
