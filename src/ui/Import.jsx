import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, Icon, MONTHS, Progress, call, eta, explain, files, num, size, useEvent } from './lib.jsx';
import { Face, MixChoice } from './Home.jsx';
import { dateText } from './tags.js';

const count = (k, one, many) => k > 0 && `${num(k)} ${k === 1 ? one : many}`, both = r => [count(r.photos, 'photo', 'photos'), count(r.videos, 'video', 'videos')].filter(Boolean).join(' and ');

// What is in the chosen folder and not in the library yet, counted before anything is copied.
export function ImportFolder({ app, folder, onClose, onStart, onClear }) {
  const [seen, setSeen] = useState(0), [cmp, setCmp] = useState(null), [r, setR] = useState(null), [err, setErr] = useState(''), [who, setWho] = useState(app.people[0]?.id ?? 1);
  useEvent(m => { if (m.type === 'importLook') m.data.compare ? setCmp(m.data.compare) : setSeen(m.data.count); });
  useEffect(() => { let on = true; setR(null); setErr(''); setSeen(0); setCmp(null); call('lookImport').then(x => on && setR(x), e => on && e.message !== 'STOPPED' && setErr(e.message)); return () => { on = false; }; }, [folder]);
  const close = () => { call('stopImport').catch(() => {}); onClose(); }, ask = app.people.length > 1 && r && !r.known, twin = r?.same[ask ? who : r.owner] || { photos: 0, videos: 0, bytes: 0 };
  const fresh = r && { photos: r.photos - twin.photos, videos: r.videos - twin.videos, bytes: r.bytes - twin.bytes }, n = r ? fresh.photos + fresh.videos : 0, same = twin.photos + twin.videos, had = r ? r.had + same : 0, full = n > 0 && fresh.bytes + 5e8 > r.free, start = () => { onClose(); onStart(ask ? who : 0); };
  return <Dialog title={`Import ${folder.name}`} onClose={close}><p className="path">{folder.path}</p>{err ? <p className="warn" role="alert">{err}</p>
    : !r ? <><p className="seek" role="status"><i />{cmp ? 'Checking which ones you already have' : seen ? `Looking through the folder, ${num(seen)} found so far` : 'Looking through the folder'}</p>{cmp?.total > 0 && <Progress value={cmp.done / cmp.total} />}</>
      : !n && !had ? <p>There are no photos or videos in this folder.</p>
        : <>{n > 0 ? <p className="found"><b>{both(fresh)}</b><span>{size(fresh.bytes)} to copy</span></p> : <p className="found"><b>Nothing new</b><span>All {files(had)} are already in your library.</span></p>}
          <ul className="plain">{n > 0 && had > 0 && <li>{files(had)} already in your library {had === 1 ? 'is' : 'are'} not copied again.</li>}{!n && same > 0 && <li>Dumpy can still add the folder names, so you can search for them.</li>}{n > 0 && <><li>Folder names become tags you can search for.</li><li>The folder itself is not changed. Afterwards you can choose to remove the originals.</li></>}</ul>
          {ask && <><h3>Whose photos are these?</h3><div className="who" role="radiogroup" aria-label="Whose photos are these?">{app.people.map(p => <button type="button" key={p.id} role="radio" aria-checked={who === p.id} onClick={() => setWho(p.id)}><Face p={p} s={22} />{p.name}</button>)}</div></>}
          {full && <p className="warn">This drive has {size(r.free)} free, which is not enough.</p>}</>}
    {r?.failedFolders > 0 && <p className="warn">{r.failedFolders === 1 ? 'One folder' : `${num(r.failedFolders)} folders`} inside could not be opened.</p>}
    <div className="dialog-actions">{!n && had > 0 && !same ? <button className="btn" disabled={!!app.job} onClick={() => { onClose(); onClear(); }}>Remove the originals</button> : <button className="btn" onClick={close}>{!r || n || same ? 'Cancel' : 'Close'}</button>}
      {(!r || n > 0 || same > 0) && !err ? <button className="btn primary" disabled={!r || full || !!app.job} onClick={start}>{n ? `Import ${files(n)}` : same ? 'Add the folder names' : 'Import'}</button> : had > 0 ? <button className="btn primary" onClick={close}>Done</button> : <button className="btn primary" onClick={() => app.importFolder()}>Choose another folder</button>}</div>{r && app.job && <p className="hint">Another copy is still running. Wait for it to finish first.</p>}</Dialog>;
}

const left = o => o.cloud ? `${o.cloud} keeps this folder in step with your other devices. Removing files here would remove them there too, so they stay.` : o.why === 'binoff' ? 'The Recycle Bin is switched off for this drive, so they stay.' : o.why ? 'This drive has no Recycle Bin, so they stay.' : `${size(o.bytes)} could be freed`;

export function Imported({ app, r, onClose, onClear }) {
  const mix = app.prefs.mix, owner = app.people.find(p => p.id === r.owner), old = r.duplicates + (r.skipped || 0), [o, setO] = useState(null), go = p => { onClose(); app.go(p); };
  useEffect(() => { if (r.status === 'done') call('originals').then(setO, () => {}); }, []);
  return <Dialog title={r.error ? 'The import stopped' : r.status === 'paused' ? 'Import paused' : r.copied ? `${files(r.copied)} imported` : 'Your library is up to date'} onClose={onClose}>
    {r.error ? <p>{explain(r.error)}</p> : r.status === 'paused' && <p>Everything copied so far is saved. Import the same folder again to continue.</p>}
    {old > 0 && <p>{files(old)} {old === 1 ? 'was' : 'were'} already in your library and not copied again.</p>}
    {owner && !owner.shared && app.people.length > 1 && r.copied > 0 && <p>They show under {owner.name}, because {owner.name}'s photos are not shared with Everyone.</p>}
    <ul className="todo">{r.undated > 0 && <li><Icon n="undated" /><p><b>{files(r.undated)} {r.undated === 1 ? 'has' : 'have'} no date</b><small>Give them a year. The month is optional.</small></p><button className="btn" onClick={() => go('undated')}>Review</button></li>}
      {o?.n > 0 && <li><Icon n="folder" /><p><b>The originals are still in {o.name}</b><small>{left(o)}</small></p>{!o.cloud && !o.why && <button className="btn" onClick={() => { onClose(); onClear(); }}>Remove</button>}</li>}</ul>
    {r.copied > 0 && !mix && <><h3>Where should photos from folders show?</h3><MixChoice app={app} /></>}
    {r.failed?.length > 0 && <details><summary>{files(r.failed.length)} could not be copied</summary><ul className="kept">{r.failed.slice(0, 200).map(f => <li key={f.path}><span>{f.name}</span><small>{f.reason}</small></li>)}</ul></details>}
    <div className="dialog-actions">{r.copied > 0 ? <button className="btn primary" onClick={() => go(mix === 'apart' ? 'imported' : r.copied > r.undated || mix === 'all' ? 'photos' : 'undated')}>Show them</button> : <button className="btn primary" onClick={onClose}>Done</button>}</div></Dialog>;
}

// Removing the originals: what will happen, then the work, then where everything is.
export function Originals({ app, from, onClose }) {
  const [o, setO] = useState(null), [p, setP] = useState(null), [r, setR] = useState(null), [err, setErr] = useState('');
  const look = () => call('originals').then(setO, e => setErr(e.message)); useEffect(() => { (from ? call('openImported', from) : Promise.resolve()).then(look, e => setErr(e.message)); }, []); useEvent(m => { if (m.type === 'originals') setP(m.data); });
  const go = async () => { setErr(''); setR(null); setP({ done: 0, total: o.n, bytes: 0, all: 1 }); app.setJob('originals'); try { const x = await call('removeOriginals'); setR(x); } catch (e) { setErr(e.message); } setP(null); app.setJob(null); app.reload(); look(); };
  const t0 = useRef(0), gone = p?.bytes > 0 ? (Date.now() - (t0.current ||= Date.now())) / 1000 : (t0.current = 0), left = gone > 4 ? gone * (p.all - p.bytes) / p.bytes : 0;
  if (err) return <Dialog title="Nothing was removed" onClose={onClose}><p>{err}</p><div className="dialog-actions"><button className="btn primary" onClick={onClose}>Close</button></div></Dialog>;
  if (p) return <Dialog title="Checking and moving" onClose={() => {}}><p>{size(p.bytes)} of {size(p.all)} checked, {num(p.done)} of {files(p.total)} finished.</p><Progress value={p.bytes / (p.all || 1)} /><p className="hint">{p.done === p.total ? 'Finishing' : left > 0 ? eta(left) : 'The largest files come last.'}</p><p className="path">{p.name || ' '}</p><div className="dialog-actions"><button className="btn" onClick={() => call('stop')}>Stop</button></div></Dialog>;
  if (r) { const n = r.removed.length; return <Dialog title={n ? `${files(n)} moved to the Recycle Bin` : 'All originals stay'} onClose={onClose}>
    {r.status === 'nobin' ? <p className="warn">The last file did not show up in the Recycle Bin, so Dumpy stopped there. Its copy in your library was checked just before and is complete.</p> : r.status === 'stopped' ? <p>You stopped it. The other originals are still in the folder.</p> : r.error && <p className="warn">{explain(r.error)}</p>}
    {n > 0 && r.status !== 'nobin' && <p>To get the {size(r.bytes)} back, empty the Recycle Bin. Until then you can restore every file from there.</p>}
    {r.full && <p className="warn">The Recycle Bin is full. Empty it, then continue with the rest.</p>}
    {n > 0 && <details><summary>Where each file is now</summary><ul className="kept where">{r.removed.slice(0, 500).map(f => <li key={f.from}><span>{f.name}<small>Was in {f.from.slice(0, -f.name.length - 1)}</small></span><button className="btn quiet" onClick={() => call('reveal', f.id)}>Show the copy</button></li>)}{n > 500 && <li><small>And {num(n - 500)} more. Open any photo and press I to see where it is.</small></li>}</ul></details>}
    {r.kept.length > 0 && <details open={!n}><summary>{files(r.kept.length)} stayed in the folder</summary><ul className="kept">{r.kept.slice(0, 500).map(f => <li key={f.path}><span>{f.name}</span><small>{f.reason}</small></li>)}</ul></details>}
    <div className="dialog-actions">{n > 0 && <button className="btn" onClick={() => call('openBin')}>Open the Recycle Bin</button>}{o?.n > 0 && (r.full || r.status === 'stopped') ? <button className="btn primary" onClick={go}>Continue</button> : <button className="btn primary" onClick={onClose}>Done</button>}</div></Dialog>; }
  if (!o) return <Dialog title="Remove the originals?" onClose={onClose}><p className="seek" role="status"><i />Looking through the folder</p></Dialog>; const no = o.cloud || o.why;
  return <Dialog title={no || !o.n ? 'The originals stay' : 'Remove the originals?'} onClose={onClose}><p className="path">{o.path}</p>
    {no ? <p>{left(o)}</p> : !o.n ? <p>There is nothing in this folder that Dumpy has a checked copy of.</p> : <><p className="found"><b>{files(o.n)}</b><span>{size(o.bytes)}</span></p>
      <ul className="plain"><li>Every original is read again and compared with its checked copy in Dumpy. If anything differs, the original stays.</li><li>They go to the Recycle Bin, so you can still restore them.</li><li>{o.others > 0 ? `${files(o.others)} Dumpy has no copy of, other kinds of files and the folders stay.` : 'Other kinds of files and the folders stay.'}</li><li>Dumpy then holds the only copy, in {o.library}.</li></ul>
      {o.room < o.bytes && <p className="warn">The Recycle Bin has room for about {size(o.room)}. The rest stays until you empty it.</p>}</>}
    <div className="dialog-actions">{no || !o.n ? <button className="btn primary" onClick={onClose}>Close</button> : <><button className="btn" onClick={onClose}>Keep them</button><button className="btn danger" disabled={!!app.job} onClick={go}>Move to the Recycle Bin</button></>}</div></Dialog>;
}

const thisYear = new Date().getFullYear();
export const goodYear = y => /^\d{4}$/.test(y) && +y >= 1826 && +y <= thisYear;
/** A year, and a month only if it is known. */
export function When({ year, month, onChange, auto }) {
  return <span className="when"><input inputMode="numeric" maxLength="4" placeholder="Year" aria-label="Year" autoFocus={auto} value={year} aria-invalid={year.length === 4 && !goodYear(year) || undefined} onChange={e => onChange({ year: e.target.value.replace(/\D/g, ''), month })} />
    <select aria-label="Month, if you know it" value={month} onChange={e => onChange({ year, month: +e.target.value })}><option value="0">Month not known</option>{MONTHS.map((m, i) => <option key={m} value={i + 1} disabled={+year === thisYear && i > new Date().getMonth()}>{m}</option>)}</select></span>;
}
// Corrects the date of single photos.
export function SetDate({ app, ids, now, onClose }) {
  const [w, setW] = useState({ year: now?.year || '', month: now?.month || 0 }), [day, setDay] = useState(now?.day || ''), [err, setErr] = useState(''), most = w.month ? new Date(+w.year || 2024, w.month, 0).getDate() : 0;
  const go = async e => { e.preventDefault(); try { await app.date([[ids, dateText(w.year, w.month) + (w.month && day ? `-${String(day).padStart(2, '0')}` : '')]]); onClose(); } catch (x) { setErr(x.message); } };
  return <Dialog title={ids.length === 1 ? 'When was this taken?' : `When were these ${num(ids.length)} taken?`} onClose={onClose}><form onSubmit={go}><div className="when-row"><When {...w} onChange={setW} auto />{w.month > 0 && <select aria-label="Day, if you know it" value={day > most ? '' : day} onChange={e => setDay(+e.target.value || '')}><option value="">Day not known</option>{Array.from({ length: most }, (_, i) => <option key={i}>{i + 1}</option>)}</select>}</div><p className="hint">Only the date shown in Dumpy changes, not the file.</p>{err && <p className="warn" role="alert">{err}</p>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!goodYear(w.year)}>Set the date</button></div></form></Dialog>;
}
