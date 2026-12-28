import { useMemo, useState } from 'react';
import { Icon, files, num, shortDay, thumb } from './lib.jsx';
import { A } from './rows.js';
import { Viewer } from './Viewer.jsx';
import { When, goodYear } from './Import.jsx';
import { dateText, guessDate } from './tags.js';

const FEW = 16;
/** Photos that do not say when they were taken, folder by folder. A year is enough; what a folder's name says is filled in already. */
export function Review({ app, list, who }) {
  const groups = useMemo(() => { const m = new Map(); for (const r of list) { const g = m.get(r[A.from]); g ? g.push(r) : m.set(r[A.from], [r]); } return [...m].map(([key, rows]) => { const path = key.split(' / '), days = rows.map(r => r[A.at]).sort(); return { key, rows, path, guess: guessDate(path), from: days[0], to: days.at(-1) }; }); }, [list]);
  const [draft, setDraft] = useState({}), [out, setOut] = useState(new Set()), [all, setAll] = useState(new Set()), [open, setOpen] = useState(null), [busy, setBusy] = useState(false);
  const of = g => draft[g.key] || (g.guess ? { year: String(g.guess.year), month: g.guess.month } : { year: '', month: 0 }), chosen = g => g.rows.filter(r => !out.has(r[A.id])).map(r => r[A.id]);
  const set = async jobs => { jobs = jobs.filter(j => j[0].length); if (!jobs.length) return; setBusy(true); try { await app.date(jobs); } catch (e) { app.toast(e.message); } setBusy(false); };
  const ready = groups.filter(g => goodYear(of(g).year) && chosen(g).length), sum = ready.reduce((n, g) => n + chosen(g).length, 0), rows = open ? groups.find(g => g.key === open.key)?.rows : null;
  return <section className="screen"><header className="bar"><h1>No date</h1><p className="bar-note">{num(list.length)}</p>{who}{ready.length > 1 && <button className="btn primary" disabled={busy} onClick={() => set(ready.map(g => [chosen(g), dateText(of(g).year, of(g).month)]))}>Set the dates of {num(sum)} files</button>}</header>
    {!list.length ? <div className="empty"><h2>Every photo has a date</h2><p>Photos without one would wait here.</p><button className="btn primary" onClick={() => app.go('photos')}>Go to Photos</button></div> : <div className="review">
      <p className="review-note">These do not say when they were taken. Give each folder a year; the month can stay open. Click photos from another time to leave them out.</p>
      {groups.map(g => { const w = of(g), pick = chosen(g), more = all.has(g.key), shown = more ? g.rows : g.rows.slice(0, FEW), own = !draft[g.key] && g.guess; return <article key={g.key} aria-label={g.key}>
        <header><h2>{g.path.at(-1)}</h2>{g.path.length > 1 && <span>in {g.path.slice(0, -1).join(' / ')}</span>}<em>{pick.length === g.rows.length ? files(g.rows.length) : `${num(pick.length)} of ${num(g.rows.length)} chosen`}</em></header>
        <div className="review-strip">{shown.map(r => <div key={r[A.id]} data-out={out.has(r[A.id]) || undefined} style={{ '--r': Math.min(2.2, Math.max(.56, r[A.w] / r[A.h])) }}><button aria-pressed={!out.has(r[A.id])} aria-label={r[A.name]} title={r[A.name]} onClick={() => setOut(o => { const n = new Set(o); n.has(r[A.id]) ? n.delete(r[A.id]) : n.add(r[A.id]); return n; })} style={{ background: r[A.color] || undefined }}>{r[A.thumb] === 1 ? <img src={thumb(r[A.id])} alt="" loading="lazy" decoding="async" draggable="false" /> : <small>{r[A.name]}</small>}{!!r[A.video] && <Icon n="play" s={13} fill />}</button><button className="review-open" aria-label={`Open ${r[A.name]}`} title="Open" onClick={() => setOpen({ key: g.key, id: r[A.id] })}><Icon n="search" s={14} /></button></div>)}
          {!more && g.rows.length > FEW && <button className="review-more" onClick={() => setAll(new Set(all).add(g.key))}>{num(g.rows.length - FEW)} more</button>}</div>
        <form onSubmit={e => { e.preventDefault(); set([[pick, dateText(w.year, w.month)]]); }}><When {...w} onChange={v => setDraft({ ...draft, [g.key]: v })} />{own ? <small>From the folder name</small> : null}<button className="btn" disabled={busy || !goodYear(w.year) || !pick.length}>Set the date</button>
          <button type="button" className="textlink" disabled={busy || !pick.length} title="This can be the day a file was copied or downloaded instead of the day it was taken" onClick={() => set([[pick, null]])}>Use the file {g.rows.length === 1 ? 'date' : 'dates'}, {g.from.slice(0, 10) === g.to.slice(0, 10) ? shortDay(g.from) : `${shortDay(g.from)} to ${shortDay(g.to)}`}</button></form></article>; })}</div>}
    {rows?.length > 0 && <Viewer list={rows} at={Math.max(0, rows.findIndex(r => r[A.id] === open.id))} app={app} albumPicker={app.pickAlbum} onMove={n => setOpen({ ...open, id: rows[n][A.id] })} onClose={() => setOpen(null)} />}</section>;
}
