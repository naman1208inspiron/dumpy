import { useEffect, useMemo, useRef, useState } from 'react';
import { MONTHS, calm, dateLabel, num, parts, thumb, Icon } from './lib.jsx';

const H = 44, STEP = 20; // row height, degrees between rows
function Wheel({ label, options, index, onMove, onSettle }) {
  const box = useRef(), pos = useRef(index), vel = useRef(0), raf = useRef(0), drag = useRef(null), last = useRef(index), idle = useRef(0), live = useRef({});
  live.current = { options, onMove, onSettle };
  const clamp = v => Math.max(0, Math.min(live.current.options.length - 1, v));
  const paint = () => {
    for (const el of box.current.children) {
      const d = el.dataset.i - pos.current, a = Math.abs(d);
      el.style.visibility = a > 4.2 ? 'hidden' : 'visible';
      if (a <= 4.2) { el.style.transform = `rotateX(${-d * STEP}deg) translateZ(${H * 2.86}px)`; el.style.opacity = Math.max(0, 1 - a * 0.23); el.classList.toggle('on', a < 0.5); }
    }
    const n = Math.round(clamp(pos.current)); if (n !== last.current) { last.current = n; live.current.onMove(n); }
  };
  const settle = target => {
    cancelAnimationFrame(raf.current); target = Math.round(clamp(target));
    if (calm()) { pos.current = target; paint(); live.current.onSettle(target); return; }
    let t = performance.now();
    const tick = now => {
      const dt = Math.min(0.032, (now - t) / 1000); t = now;
      vel.current += (-190 * (pos.current - target) - 25 * vel.current) * dt; pos.current += vel.current * dt;
      if (Math.abs(pos.current - target) < 0.004 && Math.abs(vel.current) < 0.05) { pos.current = target; vel.current = 0; paint(); live.current.onSettle(target); return; }
      paint(); raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  // Follow the gallery unless a hand is on the wheel.
  useEffect(() => { if (drag.current || idle.current) return; cancelAnimationFrame(raf.current); last.current = index; let t0 = performance.now(), from = pos.current; if (Math.abs(from - index) < 0.01 || calm()) { pos.current = index; paint(); return; }
    const go = now => { const k = Math.min(1, (now - t0) / 220); pos.current = from + (index - from) * (1 - (1 - k) ** 3); paintOnly(); if (k < 1) raf.current = requestAnimationFrame(go); }; const paintOnly = () => { const keep = live.current.onMove; live.current.onMove = () => {}; paint(); live.current.onMove = keep; }; raf.current = requestAnimationFrame(go); }, [index, options]);
  useEffect(() => { const el = box.current.parentElement; const wheel = e => { e.preventDefault(); cancelAnimationFrame(raf.current); vel.current = 0; pos.current = clamp(pos.current + e.deltaY / (e.deltaMode ? 3 : 110)); paint(); clearTimeout(idle.current); idle.current = setTimeout(() => { idle.current = 0; settle(pos.current); }, 130); };
    el.addEventListener('wheel', wheel, { passive: false }); return () => { el.removeEventListener('wheel', wheel); clearTimeout(idle.current); cancelAnimationFrame(raf.current); }; }, []);
  const down = e => { e.currentTarget.setPointerCapture(e.pointerId); cancelAnimationFrame(raf.current); vel.current = 0; drag.current = { y: e.clientY, p: pos.current, t: e.timeStamp, ly: e.clientY, moved: false }; };
  const move = e => { const d = drag.current; if (!d) return; if (Math.abs(e.clientY - d.y) > 4) d.moved = true; const dt = e.timeStamp - d.t; if (dt > 0) vel.current = 0.7 * vel.current + 0.3 * (-(e.clientY - d.ly) / H / dt * 1000); d.t = e.timeStamp; d.ly = e.clientY; pos.current = Math.max(-0.6, Math.min(live.current.options.length - 0.4, d.p - (e.clientY - d.y) / H)); paint(); };
  const up = e => { const d = drag.current; if (!d) return; drag.current = null; if (!d.moved) { const r = e.currentTarget.getBoundingClientRect(); vel.current = 0; settle(pos.current + Math.round((e.clientY - r.top - r.height / 2) / (H * 0.9))); } else { if (e.timeStamp - d.t > 80) vel.current = 0; settle(pos.current + vel.current * 0.28); } };
  const key = e => { const k = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5, Home: -999, End: 999 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); vel.current = 0; settle(Math.round(pos.current) + k); } };
  const max = Math.max(1, ...options.map(o => o.count));
  return <div className="wheel" tabIndex="0" role="spinbutton" aria-label={label} aria-valuenow={options[index]?.v} aria-valuetext={`${options[index]?.label}, ${options[index]?.count} photos`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
    <div className="drum" ref={box}>{options.map((o, i) => <div key={o.v} data-i={i} className={o.count ? 'slot' : 'slot none'}><span>{o.label}</span><i style={{ width: o.count ? 4 + 20 * Math.sqrt(o.count / max) : 0 }} /></div>)}</div></div>;
}

export function Roller({ index, date, onJump }) {
  // index: { days: Map(YYYY-MM-DD -> {count, cover, color}), sorted: ascending day keys }
  const [cur, setCur] = useState(date), moving = useRef(false);
  useEffect(() => { if (!moving.current) setCur(date); }, [date]);
  const [y, m, d] = parts(cur);
  const sums = useMemo(() => { const by = {}; for (const [k, v] of index.days) for (const p of [k.slice(0, 4), k.slice(0, 7)]) by[p] = (by[p] || 0) + v.count; return by; }, [index]);
  const pad = n => String(n).padStart(2, '0'), key = (Y, M, D) => `${Y}-${pad(M)}-${pad(Math.min(D, new Date(Y, M, 0).getDate()))}`;
  const years = useMemo(() => Object.keys(sums).filter(k => k.length === 4).sort().map(v => ({ v: +v, label: v, count: sums[v] })), [sums]);
  const months = useMemo(() => MONTHS.map((n, i) => ({ v: i + 1, label: n.slice(0, 3), count: sums[`${y}-${pad(i + 1)}`] || 0 })), [sums, y]);
  const len = new Date(y, m, 0).getDate();
  const days = useMemo(() => Array.from({ length: len }, (_, i) => ({ v: i + 1, label: String(i + 1), count: index.days.get(key(y, m, i + 1))?.count || 0 })), [index, y, m, len]);
  const nearest = k => { const s = index.sorted; let lo = 0, hi = s.length; while (lo < hi) { const c = (lo + hi) >> 1; s[c] < k ? lo = c + 1 : hi = c; } const a = s[lo - 1], b = s[lo]; if (!a || b === k) return b || a; if (!b) return a; return Date.parse(k) - Date.parse(a) <= Date.parse(b) - Date.parse(k) ? a : b; };
  const curRef = useRef(cur); curRef.current = cur;
  const move = f => { moving.current = true; const n = f(parts(curRef.current)); curRef.current = n; setCur(n); };
  const settle = () => { const k = nearest(curRef.current); moving.current = false; if (k) { setCur(k); onJump(k); } };
  const jump = k => { moving.current = false; setCur(k); onJump(k); };
  const hit = index.days.get(cur), near = hit ? cur : nearest(cur), show = index.days.get(near);
  const today = new Date(), first = (new Date(y, m - 1, 1).getDay() + 6) % 7, peak = Math.max(1, ...days.map(x => x.count));
  if (!index.sorted.length) return null;
  return <aside className="roller" aria-label="Jump to a date">
    <div className="preview" style={{ background: show?.color || undefined }}>{show && <img key={show.cover} src={thumb(show.cover)} alt="" onError={e => { e.target.style.visibility = 'hidden'; }} />}</div>
    <p className="preview-line"><b>{dateLabel(cur, show?.rough && hit ? show.rough : 0)}</b><span>{hit ? `${num(hit.count)} ${hit.count === 1 ? 'photo' : 'photos'}` : `No photos. Nearest is ${parts(near)[2]} ${MONTHS[parts(near)[1] - 1]}.`}</span></p>
    <div className="wheels"><div className="lens" />
      <Wheel label="Year" options={years} index={Math.max(0, years.findIndex(o => o.v === y))} onMove={i => move(([, M, D]) => key(years[i].v, M, D))} onSettle={settle} />
      <Wheel label="Month" options={months} index={m - 1} onMove={i => move(([Y, , D]) => key(Y, i + 1, D))} onSettle={settle} />
      <Wheel label="Day" options={days} index={d - 1} onMove={i => move(([Y, M]) => key(Y, M, i + 1))} onSettle={settle} /></div>
    <div className="heat"><div className="heat-week">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <span key={i}>{w}</span>)}</div><div className="heat-days">{Array.from({ length: first }, (_, i) => <span key={'b' + i} />)}{days.map(o => <button key={o.v} disabled={!o.count} aria-label={`${o.v} ${MONTHS[m - 1]}, ${o.count} photos`} aria-current={o.v === d ? 'date' : undefined} style={{ '--heat': o.count ? 0.18 + 0.82 * Math.sqrt(o.count / peak) : 0 }} data-strong={o.count / peak > 0.3 || undefined} onClick={() => jump(key(y, m, o.v))}>{o.v}</button>)}</div></div>
    <div className="jumps"><button onClick={() => jump(nearest(`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`))}>Today</button><button onClick={() => jump(index.sorted[Math.floor(Math.random() * index.sorted.length)])}><Icon n="shuffle" s={16} />Random day</button><button onClick={() => jump(index.sorted[0])}>First</button><button onClick={() => jump(index.sorted.at(-1))}>Latest</button></div>
  </aside>;
}
