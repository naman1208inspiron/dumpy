import { useEffect, useMemo, useRef, useState } from 'react';
import { A } from '../../src/ui/Gallery.jsx';
import { Dialog, Icon, files, iso, monthsAgo, num, shortDay, size, thumb, when } from '../../src/ui/lib.jsx';
import { Tile } from './Tile.jsx';
import { act } from './native.js';
import { KINDS, Ticks, explain, n } from './main.jsx';

const before = d => iso(new Date(Date.now() - d * 864e5));
// The same groups the laptop knows (see chosen() in src/main/main.js), worked out here so that every photo can be shown.
const WAYS = [['bigger100', 'Big files', 'Over 100 MB each', r => r[A.size] > 100e6], ['older30', 'Older than a month', 'Recent ones stay', r => r[A.at] < before(30)], ['older365', 'Older than a year', 'Keeps this year', r => r[A.at] < before(365)], ['last2', 'The last 2 months', 'Keeps older ones', r => r[A.at] >= monthsAgo(2)], ['all', 'Everything received', 'The phone starts empty', () => true]];
const sum = l => l.reduce((t, r) => t + r[A.size], 0);

export function Free({ app }) {
  const [snap, setSnap] = useState(false);
  const { items, laptop: l, state, sort } = app, [way, setWay] = useState(null), safe = useMemo(() => l ? items.filter(r => state(r) === 2) : [], [items, l?.got]), st = l?.status || {}, [went, setWent] = useState(0), at = n(st['freed.at']), done = went > 0 && at > went, working = went > 0 && !done;
  // Android's back button goes from a group to Free up, not all the way home.
  useEffect(() => { if (!way) return; const b = e => { e.preventDefault(); setWay(null); }; addEventListener('goback', b); return () => removeEventListener('goback', b); }, [way]);
  if (way) return <Review app={app} way={way} rows={safe.filter(way[3])} onBack={() => setWay(null)} onGo={t => { setWent(t); setWay(null); }} />;
  return <section className="page-of free"><h1>Free up</h1>
    {(done || working) && <div className="gain"><strong>{done ? size(n(st.freed)) : 'Checking'}</strong><span>{done ? `freed. ${files(n(st['freed.files']))} left this phone${n(st['freed.kept']) ? `, ${num(n(st['freed.kept']))} stayed because a check failed or you kept them` : ''}.` : `Your laptop reads each copy again. Android then asks you to allow it.`}</span>{done && st['freed.error'] && <p className="warn">{explain(st['freed.error'])}</p>}</div>}
    <h2>Look through</h2><div className="ways">{Object.entries(KINDS).map(([k, t]) => { const x = t.rows(items); return <button key={k} disabled={!x.length} onClick={() => sort({ kind: k, ...t })}><span className="fan" aria-hidden="true">{x.slice(0, 3).map(r => <img key={r[A.id]} src={thumb(r[A.id])} alt="" />)}</span><b>{t.title}</b><small>{num(x.length)}, swipe to delete or keep</small><em>{size(sum(x))}</em></button>; })}</div>
    {l && <><h2 className="got"><Ticks n={2} />Safe on your laptop<small>{safe.length ? `${num(safe.length)} received and checked${n(st.last) ? `, last ${when(n(st.last))}` : ''}` : 'Nothing received yet'}</small></h2>
      <div className="ways">{WAYS.map(w => { const x = safe.filter(w[3]); return <button key={w[0]} disabled={!x.length || working} onClick={() => setWay(w)}><span className="fan" aria-hidden="true">{x.slice(0, 3).map(r => <img key={r[A.id]} src={thumb(r[A.id])} alt="" />)}</span><b>{w[1]}</b><small>{num(x.length)}, {w[2][0].toLowerCase() + w[2].slice(1)}</small><em>{size(sum(x))}</em></button>; })}</div>
      <button className="line snap-line" onClick={() => setSnap(true)}><Icon n="chat" /><span>Snapchat Memories<small>Move them to your laptop</small></span><Icon n="right" /></button></>}
    {snap && <Dialog title="Move your Snapchat Memories" onClose={() => setSnap(false)}><ol className="steps"><li>In Snapchat, open your profile, the settings wheel, then <b>My Data</b>. Turn on <b>Export your Memories</b> and <b>Export JSON Files</b>, choose all time, and send the request.</li><li>Snapchat emails you when it is ready. Open that email <b>on your laptop</b> and download the ZIP files.</li><li>On the laptop, choose <b>Add photos</b>, then <b>Snapchat</b>.</li></ol><p className="hint">Delete them in Snapchat only after your laptop says the copies are checked.</p><div className="dialog-actions"><button className="btn primary" onClick={() => setSnap(false)}>Got it</button></div></Dialog>}
  </section>;
}

// Every photo of a group, each with the sign that the laptop received it. A tap leaves one on the phone.
function Review({ app: { laptop: l, look }, way, rows, onBack, onGo }) {
  const [keep, setKeep] = useState(() => new Set()), [ask, setAsk] = useState(false), [show, setShow] = useState(120), go = rows.filter(r => !keep.has(r[A.id])), sizes = way[0] === 'bigger100', list = useMemo(() => sizes ? [...rows].sort((a, b) => b[A.size] - a[A.size]) : rows, [rows]);
  const flip = id => { const x = new Set(now.current); if (!x.delete(id)) x.add(id); now.current = x; setKeep(x); }, now = useRef(keep), pick = { on: id => !now.current.has(id), flip, yes: 'Will be deleted', no: 'Stays on this phone' };
  const send = () => { const t = Date.now(); act('ask', `${l.hash}|clean|${way[0]}@${t}@${go.map(r => r[A.id]).join()}`); onGo(t); };
  return <section className="page-of review" onScroll={e => { const x = e.currentTarget; if (x.scrollTop + x.clientHeight > x.scrollHeight - 900 && show < list.length) setShow(show + 120); }}><header><button className="glass round" aria-label="Back" onClick={onBack}><Icon n="left" s={21} /></button><p><b>{way[1]}</b><span>{num(go.length)} of {num(rows.length)} chosen</span></p></header>
    <p className="proof"><Ticks n={2} />Your laptop received and checked all of these. Tap one to keep it here.</p>
    <div className="tiles">{list.slice(0, show).map(r => <Tile key={r[A.id]} r={r} onLook={() => look(r[A.id], list.map(x => x[A.id]), pick)}><button aria-pressed={!keep.has(r[A.id])} aria-label={`${r[A.name]}, received`} onClick={() => flip(r[A.id])}><img src={thumb(r[A.id])} alt="" loading="lazy" decoding="async" /><i><Icon n="check" s={14} /></i><Ticks n={2} s={12} /><small>{sizes ? size(r[A.size]) : shortDay(r[A.at])}</small></button></Tile>)}</div>
    <footer>{!l.here && <p className="quiet" data-away><i />Your laptop has to be on this Wi-Fi: it checks every copy again first.</p>}<button className="big danger" disabled={!go.length || !l.here} onClick={() => setAsk(true)}><Icon n="trash" />Delete {num(go.length)}, {size(sum(go))}</button></footer>
    {ask && <Dialog title={`Delete ${files(go.length)} from this phone?`} onClose={() => setAsk(false)}><p>Your laptop compares each copy once more. Only matching ones are deleted, and then the laptop may hold the only copy.</p><div className="dialog-actions"><button className="btn" onClick={() => setAsk(false)}>Keep them</button><button className="btn danger" onClick={send}>Delete</button></div></Dialog>}
  </section>;
}
