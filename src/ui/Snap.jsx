import { useEffect, useState } from 'react';
import { Dialog, Progress, call, explain, num, shortDay, size, useEvent } from './lib.jsx';
import { Face, MixChoice } from './Home.jsx';

const snaps = n => `${num(n)} ${n === 1 ? 'snap' : 'snaps'}`, both = (p, v) => [p > 0 && `${num(p)} ${p === 1 ? 'photo' : 'photos'}`, v > 0 && `${num(v)} ${v === 1 ? 'video' : 'videos'}`].filter(Boolean).join(' and ');
const list = a => a.length > 3 ? `${a.slice(0, 3).join(', ')} and ${a.length - 3} more` : a.join(' and ');

/** Copies Snapchat Memories from the files Snapchat sends on request. */
export function SnapImport({ app, onClose, onStart, onFree }) {
  const [who, setWho] = useState(app.people[0]?.id ?? 1), [had, setHad] = useState(null), [got, setGot] = useState(null), [seen, setSeen] = useState(0), [r, setR] = useState(null), [err, setErr] = useState(''), [captions, setCaptions] = useState(true);
  useEvent(m => { if (m.type === 'importLook') setSeen(m.data.count || 0); });
  useEffect(() => { let on = true; setHad(null); call('snapState', who).then(x => on && setHad(x), () => {}); return () => { on = false; }; }, [who]);
  const pick = async unpacked => { setErr(''); try { const g = await call('pickSnap', who, !!unpacked); if (!g) return; setR(null); setSeen(0); setGot(g); setR(await call('lookSnap')); } catch (e) { if (e.message !== 'STOPPED') setErr(e.message); } };
  const close = () => { if (got) call('stopImport').catch(() => {}); onClose(); }, n = r ? r.photos + r.videos : 0, full = n > 0 && r.bytes * 1.1 + 5e8 > r.free;
  if (!got) return <Dialog title="Bring your snaps home" onClose={onClose}><p>Snapchat keeps your Memories on its own servers. It gives you a copy when you ask for one, and Dumpy reads that copy.</p>
    <ol className="steps"><li>In Snapchat, open your profile, then the settings wheel, then <b>My Data</b>.</li><li>Turn on <b>Export your Memories</b> and <b>Export JSON Files</b>. Choose all time, then send the request.</li><li>Snapchat emails you when it is ready, after a few hours or some days. Download every ZIP file on this laptop soon, because the links stop working after a few days.</li><li>Choose the ZIP files here. There is no need to unpack them.</li></ol>
    {app.people.length > 1 && <><h3>Whose snaps are these?</h3><div className="who" role="radiogroup" aria-label="Whose snaps are these?">{app.people.map(p => <button type="button" key={p.id} role="radio" aria-checked={who === p.id} onClick={() => setWho(p.id)}><Face p={p} s={22} />{p.name}</button>)}</div></>}
    {err && <p className="warn" role="alert">{err}</p>}
    <p className="hint card-hint"><button type="button" className="textlink" onClick={() => pick(true)}>I unpacked them already</button>{had?.n > 0 && <>. {snaps(had.n)} copied so far. <button type="button" className="textlink" onClick={() => { onClose(); onFree(who); }}>Free up space in Snapchat</button></>}</p>
    <div className="dialog-actions"><button className="btn" onClick={onClose}>Not now</button><button className="btn primary" data-focus disabled={!!app.job} onClick={() => pick()}>Choose the ZIP files</button></div>{app.job && <p className="hint">Another copy is still running. Wait for it to finish first.</p>}</Dialog>;
  const again = <button className="btn" onClick={() => { setGot(null); setErr(''); }}>Choose other files</button>;
  return <Dialog title="Your snaps" onClose={close}><p className="path">{list(got.names)}</p>
    {err ? <p className="warn" role="alert">{explain(err)}</p> : !r ? <p className="seek" role="status"><i />{seen ? `Reading Snapchat's files, ${num(seen)} found so far` : 'Reading Snapchat\'s files'}</p>
      : !r.files ? <p>{r.bad.length && !r.listed ? 'These files are not complete. Download them from Snapchat again.' : r.listed ? 'Snapchat only sent a list, without the photos and videos. Ask again in My Data, with Export your Memories turned on.' : 'There are no Memories in these files. Choose the ZIP files Snapchat sent you.'}</p>
        : <>{n > 0 ? <p className="found"><b>{both(r.photos, r.videos)}</b><span>{size(r.bytes)} to copy{r.first ? `, from ${shortDay(r.first)} to ${shortDay(r.last)}` : ''}</span></p> : <p className="found"><b>Nothing new</b><span>All {snaps(r.had)} are already in your library.</span></p>}
          {(r.missing.length > 0 || r.bad.length > 0) && <p className="warn" role="alert">{r.bad.length > 0 ? `${list(r.bad)} cannot be read. Download ${r.bad.length === 1 ? 'it' : 'them'} again.` : `A ZIP file is missing: ${list(r.missing.map(x => x.startsWith('-') ? `the one ending in ${x}` : x))}. Put it next to the others, then choose them again.`} You can copy what is here now and add the rest later.</p>}
          <ul className="plain">{n > 0 && r.had > 0 && <li>{snaps(r.had)} already in your library {r.had === 1 ? 'is' : 'are'} not copied again.</li>}
            {r.gone > 0 && <li>Snapchat lists {snaps(r.gone)} more that {r.gone === 1 ? 'is' : 'are'} not in these files.{!r.missing.length && !r.bad.length && ' Snapchat sometimes leaves some out.'}</li>}
            {n > 0 && (r.noList ? <li>Snapchat's list of times and places is not in these files, so each snap only gets its day. The list is in the first ZIP file, if you turned on Export JSON Files.</li> : <li>Each snap gets the time and place from Snapchat's list.</li>)}
            {n > 0 && r.videoCaptions > 0 && <li>{both(0, r.videoCaptions)} {r.videoCaptions === 1 ? 'has' : 'have'} text or stickers that Snapchat keeps apart. Dumpy copies {r.videoCaptions === 1 ? 'it' : 'them'} without.</li>}</ul>
          {n > 0 && r.photoCaptions > 0 && <label className="toggle"><input type="checkbox" checked={captions} onChange={e => setCaptions(e.target.checked)} /><span>Put text and stickers back on photos<small>{both(r.photoCaptions, 0)} {r.photoCaptions === 1 ? 'has' : 'have'} them. The plain version then stays only in the ZIP file.</small></span></label>}
          {full && <p className="warn">This drive has {size(r.free)} free, which is not enough.</p>}</>}
    <div className="dialog-actions">{err || (r && !r.files) ? again : !n && r ? again : <button className="btn" onClick={close}>Cancel</button>}
      {!err && (!r || n > 0) ? <button className="btn primary" disabled={!r || full || !!app.job} onClick={() => { onClose(); onStart(captions); }}>{n ? `Copy ${snaps(n)}` : 'Copy'}</button> : <button className="btn primary" onClick={close}>Done</button>}</div></Dialog>;
}

export function Snapped({ app, r, onClose, onFree }) {
  const go = p => { onClose(); app.go(p); }, mix = app.prefs.mix, owner = app.people.find(p => p.id === r.owner);
  return <Dialog title={r.error ? 'The copy stopped' : r.status === 'paused' ? 'Copy paused' : r.copied ? `${snaps(r.copied)} copied` : 'Nothing new was copied'} onClose={onClose}>
    {r.error ? <p>{explain(r.error)}</p> : r.status === 'paused' ? <p>Everything copied so far is saved. Choose the same ZIP files again to continue.</p> : <p>Search for Snapchat in Photos to see them all.</p>}
    {r.duplicates > 0 && <p>{snaps(r.duplicates)} {r.duplicates === 1 ? 'was' : 'were'} already in your library.</p>}
    {owner && !owner.shared && app.people.length > 1 && r.copied > 0 && <p>They show under {owner.name}, because {owner.name}'s photos are not shared with Everyone.</p>}
    {r.undrawn > 0 && <p>On {both(r.undrawn, 0)} the text and stickers could not be read, so {r.undrawn === 1 ? 'it was' : 'they were'} copied without.</p>}
    {r.copied > 0 && !mix && <><h3>Where should they show?</h3><MixChoice app={app} /></>}
    {r.failed?.length > 0 && <details open><summary>{snaps(r.failed.length)} could not be copied</summary><ul className="kept">{r.failed.slice(0, 200).map(f => <li key={f.path}><span>{f.name}</span><small>{f.reason}</small></li>)}</ul></details>}
    <div className="dialog-actions">{r.status === 'done' && !r.error && <button className="btn" onClick={() => { onClose(); onFree(r.owner); }}>Free up space in Snapchat</button>}<button className="btn primary" onClick={() => r.copied ? go(mix === 'apart' ? 'imported' : 'photos') : onClose()}>{r.copied ? 'Show them' : 'Done'}</button></div></Dialog>;
}

// Snapchat lets no other app delete Memories. Dumpy checks its copies first, then shows how to do it by hand.
export function SnapFree({ app, who, onClose, onImport }) {
  const [s, setS] = useState(null), [p, setP] = useState(null), [c, setC] = useState(null), [err, setErr] = useState('');
  useEffect(() => { call('snapState', who).then(x => setS(x || { n: 0 }), e => setErr(e.message)); }, []); useEvent(m => { if (m.type === 'snapCheck') setP(m.data); });
  const check = async () => { setErr(''); setP({ done: 0, total: s.n }); app.setJob('check'); try { const x = await call('checkSnaps', who); if (!x.stopped) setC(x); } catch (e) { setErr(e.message); } app.setJob(null); setP(null); };
  if (!s) return err ? <Dialog title="Free up space in Snapchat" onClose={onClose}><p className="warn">{explain(err)}</p></Dialog> : null;
  if (p) return <Dialog title="Checking your copies" onClose={() => {}}><p>{num(p.done)} of {num(p.total)}. Every file is read from start to end.</p><Progress value={p.done / (p.total || 1)} /><div className="dialog-actions"><button className="btn" onClick={() => call('stop')}>Stop</button></div></Dialog>;
  if (!s.n) return <Dialog title="Copy your snaps first" onClose={onClose}><p>There are no snaps in your library yet.</p><div className="dialog-actions"><button className="btn primary" onClick={() => { onClose(); onImport(); }}>Copy my snaps</button></div></Dialog>;
  const lost = [s.open > 0 && `${snaps(s.open)} could not be copied.`, s.gone > 0 && `${snaps(s.gone)} on Snapchat's list ${s.gone === 1 ? 'was' : 'were'} not in the files it sent.`, s.bad > 0 && 'A ZIP file was missing or damaged.', s.away > 0 && `${snaps(s.away)} ${s.away === 1 ? 'is' : 'are'} in the trash or removed from Dumpy.`, s.videoCaptions > 0 && `${both(0, s.videoCaptions)} ${s.videoCaptions === 1 ? 'has' : 'have'} no text or stickers in the copy.`, s.plain > 0 && `${both(s.plain, 0)} ${s.plain === 1 ? 'was' : 'were'} copied without text or stickers.`].filter(Boolean), good = c && !c.bad.length;
  return <Dialog title={good ? 'Your copies are whole' : 'Free up space in Snapchat'} onClose={onClose}>
    {!c ? <p>{snaps(s.n)} copied{s.last ? `, the newest from ${shortDay(s.last)}` : ''}. Before you delete anything in Snapchat, let Dumpy check that every copy is whole.</p> : good ? <p>{snaps(c.ok)} checked. Snapchat lets no other app delete Memories, so this part is yours.</p> : <p className="warn" role="alert">{snaps(c.bad.length)} on this laptop {c.bad.length === 1 ? 'is' : 'are'} missing or damaged. Do not delete anything in Snapchat yet. Choose the ZIP files again to replace {c.bad.length === 1 ? 'it' : 'them'}.</p>}
    {lost.length > 0 && <><h3>Not in your library as they were</h3><ul className="plain">{lost.map(x => <li key={x}>{x}</li>)}</ul><p>Deleting everything in Snapchat would lose these.</p></>}
    {good && <><ol className="steps"><li>Open Snapchat and swipe up from the camera to open Memories.</li><li>Tap the tick at the top, then choose the snaps to delete.{s.last && <> Only take snaps from before <b>{shortDay(s.last)}</b>. Newer ones may not be copied yet.</>}</li><li>Tap the bin and confirm.</li></ol><p className="warn">Snapchat cannot bring deleted Memories back. Dumpy then holds your copy, in {app.root}.</p><p className="hint">Keep the ZIP files until you are done. Look through My Eyes Only yourself, because Snapchat may not include it.</p></>}
    {err && <p className="warn" role="alert">{explain(err)}</p>}
    <div className="dialog-actions">{good ? <button className="btn primary" onClick={onClose}>Done</button> : <><button className="btn" onClick={onClose}>Close</button>{c ? <button className="btn primary" onClick={() => { onClose(); onImport(); }}>Choose the ZIP files</button> : <button className="btn primary" disabled={!!app.job} onClick={check}>Check my copies</button>}</>}</div></Dialog>;
}
