import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon, MONTHS, Segments, call, calm, clock, dateLabel, dayLabel, num, parts, thumb, useSize } from './lib.jsx';
import { Roller } from './Roller.jsx';
import { Slideshow, Viewer } from './Viewer.jsx';
import { allTags, hasTag, suggest } from './tags.js';

// Column positions in a timeline row (rows are arrays to stay light at 50,000+ items).
export { A } from './rows.js'; import { A } from './rows.js';
const GAP = 4, HEAD = 58, ROW = { day: 210, month: 128, year: 68 };

function layout(list, width, density, shut) {
  const blocks = [], target = ROW[density]; let top = 0, i = 0; if (width < 100) return { blocks, height: 0 };
  const keyOf = r => density === 'year' ? r[A.at].slice(0, 4) : r[A.rough] === 2 ? r[A.at].slice(0, 4) + '~' : density === 'month' ? r[A.at].slice(0, 7) : r[A.rough] ? r[A.at].slice(0, 7) + '~' : r[A.at].slice(0, 10);
  while (i < list.length) {
    const key = keyOf(list[i]); let end = i; while (end < list.length && keyOf(list[end]) === key) end++;
    blocks.push({ top, h: HEAD, key, from: i, to: end }); top += HEAD; if (shut.has(key)) { i = end; continue; }
    while (i < end) {
      const row = []; let sum = 0;
      while (i < end) { const r = Math.min(2.6, Math.max(0.5, list[i][A.w] / list[i][A.h])); row.push([i++, r]); sum += r; if (sum * target + (row.length - 1) * GAP >= width) break; }
      const full = (width - (row.length - 1) * GAP) / sum, h = Math.round(Math.min(full, target * 1.18)); let x = 0;
      blocks.push({ top, h: h + GAP, items: row.map(([n, r]) => { const c = { n, x, w: r * h, h }; x += r * h + GAP; return c; }) }); top += h + GAP;
    }
    top += 14;
  }
  return { blocks, height: top + 80 };
}
const head = (k, density) => k.endsWith('~') ? dateLabel(k, k.length === 5 ? 2 : 1) : density === 'year' ? k : density === 'month' ? `${MONTHS[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}` : dayLabel(k);
const text = r => { const name = `${r[A.name]} ${r[A.tags] || ''}`, [y, m, d] = parts(r[A.at]); return (r[A.undated] ? name : r[A.rough] === 2 ? `${name} ${y}` : r[A.rough] ? `${name} ${MONTHS[m - 1]} ${y}` : `${name} ${d} ${MONTHS[m - 1]} ${y} ${r[A.at].slice(0, 10)}`).toLowerCase(); };

// Search by typing; the names of imported folders can be picked and stay in the box as tags.
function Search({ q, setQ, tags, picked, setPicked }) {
  const [on, setOn] = useState(false), [at, setAt] = useState(0), box = useRef(), hits = useMemo(() => on ? suggest(tags, q, picked) : [], [on, tags, q, picked]); useEffect(() => setAt(0), [q, picked]);
  const take = t => { setPicked([...picked, t.name]); setQ(''); box.current.focus(); };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); if (q) setQ(''); box.current.blur(); } else if (e.key === 'Backspace' && !q && picked.length) setPicked(picked.slice(0, -1)); else if (hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length); } else if (e.key === 'Enter' && hits[at] && q) take(hits[at]); };
  return <div className="search" onClick={() => { box.current.focus(); setOn(true); }}><Icon n="search" s={18} />{picked.map(t => <span key={t} className="tag">{t}<button aria-label={`Remove ${t}`} onClick={e => { e.stopPropagation(); setPicked(picked.filter(x => x !== t)); }}><Icon n="close" s={12} /></button></span>)}
    <input ref={box} type="search" role="combobox" aria-expanded={hits.length > 0} aria-controls="hits" aria-activedescendant={hits[at] ? `hit${at}` : undefined} placeholder={picked.length ? '' : tags.length ? 'Name, folder or date' : 'Name or date'} aria-label="Search by name, folder or date" value={q} onChange={e => { setQ(e.target.value); setOn(true); }} onFocus={() => setOn(true)} onBlur={() => setOn(false)} onKeyDown={key} />
    {hits.length > 0 && <ul id="hits" role="listbox" aria-label="Folders">{hits.map((t, i) => <li key={t.name} id={`hit${i}`} role="option" aria-selected={i === at} onPointerEnter={() => setAt(i)} onPointerDown={e => { e.preventDefault(); take(t); }}><Icon n="folder" s={17} /><span>{t.name}</span><small>{num(t.n)}</small></li>)}</ul>}</div>;
}
export function Gallery({ app, title, list: source, empty, tools, album, top }) {
  const [q, setQ] = useState(''), [picked, setPicked] = useState([]), tags = useMemo(() => allTags(source), [source]), [kind, setKind] = useState('all'), [density, setDensity] = useState('day'), [sel, setSel] = useState(new Set()), [open, setOpen] = useState(null), [show, setShow] = useState(false), [date, setDate] = useState(null), [scroll, setScroll] = useState(0);
  const [box, s] = useSize(), anchor = useRef(null), jumping = useRef(0), keep = useRef(null);
  const list = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return source.filter(r => (kind === 'all' || (kind === 'video') === !!r[A.video]) && picked.every(t => hasTag(r, t)) && (!w.length || (t => w.every(x => t.includes(x)))(text(r)))); }, [source, q, kind, picked]);
  const [folded, setFolded] = useState(new Set()), fold = k => setFolded(o => { const c = new Set(o); c.has(k) ? c.delete(k) : c.add(k); return c; }), L = useMemo(() => layout(list, s.w - 12, density, folded), [list, s.w, density, folded]);
  const index = useMemo(() => { const days = new Map(); for (const r of list) { const k = r[A.at].slice(0, 10), e = days.get(k); e ? e.count++ : days.set(k, { count: 1, cover: r[A.id], color: r[A.color], rough: r[A.rough] }); } return { days, sorted: [...days.keys()].reverse() }; }, [list]);
  const at = y => { let lo = 0, hi = L.blocks.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; L.blocks[m].top <= y ? lo = m : hi = m - 1; } return lo; };
  const topOf = useCallback(day => { const n = list.findIndex(r => r[A.at].slice(0, 10) <= day); if (n < 0) return 0; let headTop = 0; for (const b of L.blocks) { if (b.key !== undefined) { headTop = b.top; if (n < b.to && density === 'day') return b.top; } else if (b.items.at(-1).n >= n) return b.items[0].n <= n && density !== 'day' && headTop + HEAD === b.top ? headTop : b.top; } return 0; }, [list, L, density]);
  const firstVisible = y => { let i = at(y + 6); while (i < L.blocks.length && !L.blocks[i].items) i++; const b = L.blocks[i]; return b ? list[b.items[0].n]?.[A.at].slice(0, 10) : null; };
  const onScroll = e => { const y = e.currentTarget.scrollTop; setScroll(y); if (!jumping.current) { const d = firstVisible(y); if (d) { keep.current = d; setDate(d); } } };
  const jump = day => {
    const el = box.current, to = Math.min(topOf(day), L.height - s.h); cancelAnimationFrame(jumping.current); keep.current = day; setDate(day);
    const from = Math.abs(to - el.scrollTop) > 1400 && !calm() ? to + Math.sign(el.scrollTop - to) * 1400 : el.scrollTop; if (calm()) { el.scrollTop = to; return; }
    const t0 = performance.now(); const tick = t => { const k = Math.min(1, (t - t0) / 520); el.scrollTop = from + (to - from) * (1 - (1 - k) ** 4); jumping.current = k < 1 ? requestAnimationFrame(tick) : (setTimeout(() => { jumping.current = 0; }, 60), -1); }; jumping.current = requestAnimationFrame(tick);
  };
  // Hold the same day in view when the density or window width changes.
  useLayoutEffect(() => { if (keep.current && box.current && scroll > 4) box.current.scrollTop = topOf(keep.current); }, [density, s.w]);
  useEffect(() => { if (!date && list[0]) setDate(list[0][A.at].slice(0, 10)); }, [list]);
  useEffect(() => { const ids = new Set(source.map(r => r[A.id])); setSel(o => [...o].every(i => ids.has(i)) ? o : new Set([...o].filter(i => ids.has(i)))); }, [source]);
  useEffect(() => { const k = e => { if (open || show || document.querySelector('dialog[open]') || e.target.matches?.('input,select')) return; if (e.key === 'Escape') setSel(new Set()); else if (e.key === 'Delete' && sel.size) app.trash([...sel], () => setSel(new Set())); else if (e.key === 'a' && e.ctrlKey) { e.preventDefault(); setSel(new Set(list.map(r => r[A.id]))); } else if (e.key === '/') { e.preventDefault(); document.querySelector('.search input')?.focus(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [open, show, sel, list]);
  const pick = (n, e) => setSel(o => { const c = new Set(o), id = list[n][A.id]; if (e.shiftKey && anchor.current != null) { const [a, b] = [anchor.current, n].sort((x, y) => x - y); for (let i = a; i <= b && i < list.length; i++) c.add(list[i][A.id]); } else { c.has(id) ? c.delete(id) : c.add(id); anchor.current = n; } return c; });
  const click = (n, e) => { if (sel.size || e.ctrlKey || e.shiftKey) pick(n, e); else setOpen({ id: list[n][A.id], first: list[n][A.id], n, from: e.currentTarget.getBoundingClientRect() }); };
  const vis = []; if (L.blocks.length) for (let i = at(Math.max(0, scroll - 500)); i < L.blocks.length && L.blocks[i].top < scroll + s.h + 700; i++) vis.push(L.blocks[i]);
  const openAt = open ? Math.max(0, (i => i < 0 ? Math.min(open.n, list.length - 1) : i)(list.findIndex(r => r[A.id] === open.id))) : 0;
  // Closing a photo leaves the grid at that photo, wherever the arrows led, and marks it for a moment.
  const [last, setLast] = useState(null), shut = () => { const r = list[openAt], b = L.blocks.find(b => b.items && b.items.at(-1).n >= openAt), el = box.current; if (b && el && (b.top < el.scrollTop || b.top + b.h > el.scrollTop + s.h)) { cancelAnimationFrame(jumping.current); jumping.current = 0; el.scrollTop = b.top - Math.max(0, (s.h - b.h) / 2); setScroll(el.scrollTop); } if (r) setLast({ id: r[A.id], moved: r[A.id] !== open.first }); setOpen(null); };
  useEffect(() => { if (!last) return; box.current?.querySelector('[data-last] .cell-open')?.focus({ preventScroll: true }); const t = setTimeout(() => setLast(null), 1600); return () => clearTimeout(t); }, [last]);
  const ids = [...sel], allHid = sel.size > 0 && list.every(r => !sel.has(r[A.id]) || r[A.hidden]);
  return <section className="screen gallery"><header className="bar"><h1>{title}</h1><p className="bar-note">{num(list.length)}</p>{tools}
    <Search q={q} setQ={setQ} tags={tags} picked={picked} setPicked={setPicked} />
    <Segments label="Show" value={kind} onChange={setKind} options={[['all', 'All'], ['photo', 'Photos'], ['video', 'Videos']]} /><Segments label="Group by" value={density} onChange={setDensity} options={[['day', 'Days'], ['month', 'Months'], ['year', 'Years']]} />
    <button className="btn quiet" aria-label="Slideshow" title="Slideshow" disabled={!list.length} onClick={() => setShow(true)}><Icon n="play" s={18} /><span className="wide">Slideshow</span></button></header>{!q && !picked.length && top}
    <div className="gallery-body"><div className="grid" ref={box} onScroll={onScroll} tabIndex="-1">
      {!list.length ? <div className="empty">{source.length ? <><h2>No matches</h2><p>Try a different name, folder, month or year.</p><button className="btn" onClick={() => { setQ(''); setPicked([]); setKind('all'); }}>Clear search</button></> : empty}</div>
        : <div style={{ height: L.height, position: 'relative' }}>{vis.map(b => b.key !== undefined ? <div key={'h' + b.key} className="day-head" style={{ top: b.top }}><h2><button className="fold-it" aria-expanded={!folded.has(b.key)} title={folded.has(b.key) ? 'Show' : 'Fold away'} onClick={() => fold(b.key)}><Icon n="chevron" s={18} />{head(b.key, density)}</button></h2><button onClick={() => setSel(o => { const c = new Set(o), g = list.slice(b.from, b.to).map(r => r[A.id]), every = g.every(i => c.has(i)); g.forEach(i => every ? c.delete(i) : c.add(i)); return c; })}>Select {num(b.to - b.from)}</button></div>
          : b.items.map(c => { const r = list[c.n]; return <div key={r[A.id]} className="cell" data-sel={sel.has(r[A.id]) || undefined} data-last={last?.id === r[A.id] ? (last.moved ? 'moved' : '') : undefined} style={{ top: b.top, left: c.x, width: c.w, height: c.h }} draggable onDragStart={e => { e.preventDefault(); call('dragOut', sel.has(r[A.id]) ? ids : [r[A.id]]).catch(() => {}); }}>
            <button className="cell-open" onClick={e => click(c.n, e)} style={{ background: r[A.color] || undefined }} aria-label={`${r[A.name]}, ${r[A.undated] ? 'no date' : dateLabel(r[A.at], r[A.rough])}`}>{r[A.thumb] === 1 ? <img src={thumb(r[A.id])} alt="" draggable="false" /> : <small>{r[A.name]}</small>}</button>
            {density !== 'year' && <>{r[A.video] ? <span className="badge"><Icon n="play" s={12} fill />{r[A.dur] ? clock(r[A.dur]) : ''}</span> : r[A.live] ? <span className="badge"><Icon n="live" s={14} /></span> : null}{!!r[A.hidden] && <span className="badge hid" title="Hidden from the globe, stories and videos"><Icon n="eyeoff" s={14} /></span>}{!!r[A.fav] && <span className="badge fav"><Icon n="heart" s={14} fill /></span>}<button className="cell-check" aria-label={`Select ${r[A.name]}`} aria-pressed={sel.has(r[A.id])} onClick={e => pick(c.n, e)}><Icon n="check" s={14} /></button></>}</div>; }))}</div>}
    </div>{date && <Roller index={index} date={date} onJump={jump} />}</div>
    {sel.size > 0 && <div className="selection" role="toolbar" aria-label="Selected photos"><b>{num(sel.size)} selected</b><button onClick={() => app.share(list.filter(r => sel.has(r[A.id])))}><Icon n="share" s={18} />Share</button><button onClick={() => { app.favorite(ids, true); setSel(new Set()); }}><Icon n="heart" s={18} />Favourite</button><button onClick={() => { app.hide(ids, !allHid); setSel(new Set()); }} title="Hidden photos stay in Photos, but never show on the globe, in stories or in videos"><Icon n="eyeoff" s={18} />{allHid ? 'Stop hiding' : 'Hide'}</button><button onClick={() => app.setDate({ ids })}><Icon n="today" s={18} />Set the date</button><button onClick={() => app.pickAlbum(ids)}><Icon n="album" s={18} />Add to album</button>{album && <button onClick={() => { app.fromAlbum(album, ids); setSel(new Set()); }}><Icon n="close" s={18} />Remove from album</button>}<button onClick={() => app.trash(ids, () => setSel(new Set()))}><Icon n="trash" s={18} />Delete</button><button className="ib" aria-label="Clear selection" onClick={() => setSel(new Set())}><Icon n="close" s={18} /></button></div>}
    {open && list.length > 0 && <Viewer list={list} at={openAt} from={open.from} app={app} albumPicker={app.pickAlbum} onMove={n => setOpen(o => ({ ...o, id: list[n][A.id], n }))} onClose={shut} />}
    {show && <Slideshow list={list} start={L.blocks[at(scroll + 60)]?.items?.[0].n || 0} onClose={() => setShow(false)} />}
  </section>;
}
