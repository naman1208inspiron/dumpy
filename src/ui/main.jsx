import '@fontsource-variable/hanken-grotesk'; import '@fontsource-variable/bricolage-grotesque';
import './styles.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { A, Gallery } from './Gallery.jsx';
import { AddPhone, Backup, COLORS, Face, Fix, MixChoice, Setup } from './Home.jsx';
import { wants } from './Plan.jsx';
import { ImportFolder, Imported, Originals, SetDate } from './Import.jsx';
import { SnapFree, SnapImport, Snapped } from './Snap.jsx'; import { Review } from './Review.jsx';
import { allTags, hasTag } from './tags.js';
import { GLOWS, Scene, applyLook, glowOf } from './Look.jsx';
import { Explore, Opening } from './Living.jsx';
import { Story } from './Story.jsx';
import { Share } from './Share.jsx';
import { Unrolled, yearOf } from './Unrolled.jsx';
import { Hello, Invite, useInvite } from './Invite.jsx';
import { name as NAME } from '../name.json';
import { Clean, Report, usePhone } from './Phone.jsx';
import { Dock, Stage, useMoments } from './Work.jsx';
import { Dialog, Icon, MONTHS, Private, Progress, Segments, call, files, num, parts, shortDay, size, thumb, useEvent } from './lib.jsx';

// While a phone is being looked through, Home shows that instead.
const p0 = app => app.p.scanning && !app.p.items;
function Welcome({ st, done }) {
  const [hello, setHello] = useState(!st.root);
  const [path, setPath] = useState(st.root || st.suggest.path), [err, setErr] = useState(st.error || ''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { await call('openLibrary', path); done(); } catch (e) { setErr(e.message); setBusy(false); } };
  return <main className="welcome">{hello && <Hello line="Keep every photo. Get your phone back." onEnd={() => setHello(false)} />}<div className="drag" /><Scene items={[]} page="welcome" prefs={st.prefs} arrivals={[]} /><div className="welcome-text"><h1>Keep every photo. Get your phone back.</h1><p>{NAME} copies your phone's photos and videos to this laptop, checks each copy, and then lets you clear them off the phone.</p>
    <Private lines={[['lock', 'Only between your phone and this laptop', 'Photos travel by cable, or encrypted over your own Wi-Fi.'], ['nocloud', 'No account and no cloud', 'Nobody else can see them, not even the people who made this app.'], ['eyeoff', 'No ads and no tracking', 'It never reports what you do or what you have.']]} />
    <label className="field">Library folder<span><input value={path} onChange={e => setPath(e.target.value)} spellCheck="false" /><button className="btn" onClick={async () => { const f = await call('pickFolder', 'Choose where to keep your library'); if (f) setPath(f); }}>Choose</button></span></label>
    {!st.root && <p className="hint">This drive has {size(st.suggest.free)} free, the most on this laptop.</p>}{err && <p className="warn" role="alert">{err}</p>}<button className="btn primary big" disabled={busy || !path.trim()} onClick={go}>{st.root ? 'Open library' : 'Create library'}</button></div></main>;
}
function Albums({ app }) {
  const [open, setOpen] = useState(null), [ids, setIds] = useState(new Set()), [name, setName] = useState(null), [del, setDel] = useState(false);
  useEffect(() => { const b = e => { if (open) { e.preventDefault(); setOpen(null); } }; addEventListener('goback', b); return () => removeEventListener('goback', b); }, [open]);
  useEffect(() => { if (open) call('albumIds', open.id).then(x => setIds(new Set(x))); }, [open, app.items, app.albums]);
  if (open) return <><Gallery key={open.id} app={app} title={open.name} album={open.id} list={app.items.filter(r => ids.has(r[A.id]))} empty={<><h2>This album is empty</h2><p>Select photos in Photos, then choose Add to album.</p></>} tools={<><button className="btn quiet" onClick={() => setOpen(null)}><Icon n="left" s={18} />Albums</button><button className="btn quiet" onClick={() => setDel(true)}>Delete album</button></>} />
    {del && <Dialog title={`Delete the album ${open.name}?`} onClose={() => setDel(false)}><p>The photos stay in your library.</p><div className="dialog-actions"><button className="btn" onClick={() => setDel(false)}>Keep album</button><button className="btn danger" onClick={async () => { await call('deleteAlbum', open.id); setDel(false); setOpen(null); app.reload(); }}>Delete album</button></div></Dialog>}</>;
  const every = app.visible, tags = useMemo(() => allTags(every), [every]), [many, setMany] = useState(false), favs = every.filter(r => r[A.fav]), hid = every.filter(r => r[A.hidden]);
  return <section className="screen"><header className="bar"><h1>Albums</h1><button className="btn" onClick={() => setName('')}><Icon n="plus" s={18} />New album</button><button className="btn quiet" onClick={() => app.go('trash')}><Icon n="trash" s={18} />Trash</button></header>
    {<div className="albums"><button onClick={() => app.go('favourites')}><span className="cover fav">{favs[0] ? <img src={thumb(favs[0][A.id])} alt="" /> : <Icon n="heart" s={40} />}</span><b>Favourites</b><small>{num(favs.length)}</small></button>{hid.length > 0 && <button onClick={() => app.go('hidden')}><span className="cover fav"><Icon n="eyeoff" s={40} /></span><b>Hidden</b><small>{num(hid.length)}</small></button>}{app.albums.map(a => <button key={a.id} onClick={() => setOpen(a)}><span className="cover">{a.cover && <img src={thumb(a.cover)} alt="" />}</span><b>{a.name}</b><small>{num(a.count)}</small></button>)}{!app.albums.length && <button className="new-album" onClick={() => setName('')}><span className="cover"><Icon n="plus" s={34} /></span><b>New album</b><small>For a trip, a person or anything you like</small></button>}{tags.length > 0 && <><h2>Folders</h2>{(many ? tags : tags.slice(0, 18)).map(t => <button key={t.name} onClick={() => app.openTag(t.name)}><span className="cover">{t.cover ? <img src={thumb(t.cover)} alt="" loading="lazy" /> : <Icon n="folder" s={40} />}</span><b>{t.name}</b><small>{num(t.n)}</small></button>)}{!many && tags.length > 18 && <button className="new-album" onClick={() => setMany(true)}><span className="cover"><Icon n="folder" s={34} /></span><b>All {num(tags.length)} folders</b></button>}</>}</div>}
    {name !== null && <NewAlbum onClose={() => setName(null)} onMade={() => { setName(null); app.reload(); }} />}</section>;
}
function NewAlbum({ onClose, onMade }) { const [n, setN] = useState(''); return <Dialog title="New album" onClose={onClose}><form onSubmit={async e => { e.preventDefault(); if (n.trim()) onMade(await call('createAlbum', n)); }}><label className="field">Name<input autoFocus value={n} maxLength="80" onChange={e => setN(e.target.value)} /></label><div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!n.trim()}>Create album</button></div></form></Dialog>; }
function AlbumPicker({ app, ids, onClose }) { const [n, setN] = useState(''); const add = async id => { await call('addToAlbum', id, ids); app.toast(`Added ${files(ids.length)}`); app.reload(); onClose(); };
  return <Dialog title="Add to album" onClose={onClose}><div className="picker">{app.albums.map(a => <button key={a.id} onClick={() => add(a.id)}><b>{a.name}</b><small>{num(a.count)}</small></button>)}</div><form onSubmit={async e => { e.preventDefault(); if (n.trim()) add(await call('createAlbum', n)); }}><label className="field">New album<span><input value={n} maxLength="80" onChange={e => setN(e.target.value)} /><button className="btn" disabled={!n.trim()}>Create and add</button></span></label></form><div className="dialog-actions"><button className="btn" onClick={onClose}>Cancel</button></div></Dialog>; }
function Trash({ app }) {
  const [list, setList] = useState([]), [sel, setSel] = useState(new Set()), [ask, setAsk] = useState(false); const load = () => call('trashList').then(setList); useEffect(() => { load(); }, [app.items]);
  const chosen = sel.size ? list.filter(r => sel.has(r.id)) : list, only = chosen.filter(r => r.phone_deleted_at).length; const act = async fn => { try { await call(fn, chosen.map(r => r.id)); } catch (e) { app.toast(e.message); } setSel(new Set()); setAsk(false); app.reload(); load(); };
  return <section className="screen"><header className="bar"><button className="ib" aria-label="Back to albums" onClick={() => app.go('albums')}><Icon n="left" /></button><h1>Trash</h1><p className="bar-note">{list.length ? 'Items go to the Windows Recycle Bin after 30 days. The ones no longer on a phone stay until you remove them.' : ''}</p>{list.length > 0 && <><button className="btn" onClick={() => act('restore')}><Icon n="restore" s={18} />{sel.size ? `Restore ${num(sel.size)}` : 'Restore all'}</button><button className="btn danger" onClick={() => setAsk(true)}>{sel.size ? `Remove ${num(sel.size)}` : 'Empty trash'}</button></>}</header>
    {list.length ? <div className="trash-grid">{list.map(r => <button key={r.id} aria-pressed={sel.has(r.id)} onClick={() => setSel(o => { const n = new Set(o); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} style={{ background: r.color || undefined }}>{r.thumb === 1 && <img src={thumb(r.id)} alt={r.name} loading="lazy" />}<u><Icon n="check" s={14} /></u></button>)}</div> : <div className="empty"><h2>Trash is empty</h2><p>Photos you delete from the library wait here for 30 days.</p></div>}
    {ask && <Dialog title={`Remove ${files(chosen.length)} from the library?`} onClose={() => setAsk(false)}><p>They go to the Windows Recycle Bin.</p>{only > 0 && <p className="warn">{num(only)} of these {only === 1 ? 'was' : 'were'} already deleted from the phone, so this is the last copy.</p>}<div className="dialog-actions"><button className="btn" autoFocus onClick={() => setAsk(false)}>Cancel</button><button className="btn danger" onClick={() => act('purge')}>Remove</button></div></Dialog>}</section>;
}
const Row = ({ t, d, children }) => <div className="set-row"><p><b>{t}</b>{d && <small>{d}</small>}</p>{children}</div>;
function Settings({ app }) {
  const [s, setS] = useState(null), [prog, setProg] = useState(null); const [came, setCame] = useState([]), load = () => { call('importedFolders').then(setCame, () => {}); return call('stats').then(setS); }; useEffect(() => { load(); }, [app.items]); useEvent(m => { if (m.type === 'backup') setProg(m.data); });
  if (!s) return <section className="screen" />; const k = Object.fromEntries(s.byKind.map(x => [x.kind, x])), used = s.byKind.reduce((a, b) => a + b.bytes, 0);
  const back = async () => { app.setJob('backup'); try { const r = await call('backup'); if (r) app.toast(r.failed.length ? `${files(r.failed.length)} could not be copied. Run the backup again.` : `Backup complete. ${files(r.copied)} added.`); } catch (e) { app.toast(e.message); } app.setJob(null); setProg(null); load(); };
  const scan = async () => { app.setJob('rescan'); try { const r = await call('rescan'); app.toast(`${files(r.added)} added${r.missing ? `, ${files(r.missing)} missing from disk` : ', nothing missing'}.`); } catch (e) { app.toast(e.message); } app.setJob(null); app.reload(); };
  const change = async () => { const f = await call('pickFolder', 'Open or create a library'); if (f) { try { await call('openLibrary', f); location.reload(); } catch (e) { app.toast(e.message); } } };
  const log = [...s.sessions.map(x => ({ at: x.started_at, k: 'i' + x.id, t: `Copied ${files(x.copied)} from ${x.device}${x.failed ? `, ${num(x.failed)} failed` : ''}${x.status === 'done' ? '' : `, ${x.status}`}`, b: x.bytes })), ...s.cleanups.map(x => ({ at: x.at, k: 'c' + x.id, t: x.device.startsWith('folder:') ? `Moved ${files(x.files)} from ${x.device.slice(7)} to the Recycle Bin` : `Deleted ${files(x.files)} from ${x.device}`, b: x.bytes }))].sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 20);
  return <section className="screen"><header className="bar"><h1>Settings</h1></header><div className="settings">
    <section><div className="store" style={{ '--p': (k.photo?.bytes || 0) / s.total, '--v': (k.video?.bytes || 0) / s.total, '--o': Math.max(0, s.total - s.free - used) / s.total }}><i /><i /><i /></div>
      <Row t={`${size(used)} of photos and videos, ${size(s.free)} free`} d={s.root}><button className="btn" disabled={!!app.job} onClick={change}>Change folder</button></Row>
      <Row t="Second copy" d={app.job === 'backup' && prog ? `${num(prog.done)} of ${num(prog.total)} copied` : s.backup ? `Last made ${shortDay(s.backup.at)}, at ${s.backup.dest}` : 'Optional, on another drive'}>{app.job === 'backup' ? <button className="btn" onClick={() => call('stop')}>Stop</button> : <button className="btn" disabled={!!app.job} onClick={back}>Copy to a drive</button>}</Row>
      {app.job === 'backup' && prog && <Progress value={prog.done / (prog.total || 1)} />}
      <label className="set-row"><p><b>Back up when this window is closed</b><small>{NAME} waits next to the clock and starts with Windows</small></p><input type="checkbox" className="onoff" checked={app.prefs.background === 'on'} onChange={e => app.setPrefs({ background: e.target.checked ? 'on' : 'off' })} /></label></section>
    <section><h2>Look</h2><div className="glows" role="radiogroup" aria-label="Colour">{Object.entries(GLOWS).map(([k, [t, a, b]]) => <button key={k} role="radio" aria-checked={(app.prefs.glow || 'jade') === k} style={{ '--g1': a, '--g2': b }} onClick={() => app.setPrefs({ glow: k })}><i />{t}</button>)}<label aria-checked={app.prefs.glow === 'own'}><input type="color" aria-label="Your own colour" value={app.prefs.own || '#ff8fb4'} onChange={e => app.setPrefs({ glow: 'own', own: e.target.value })} /><i />Your own</label></div>
      <Row t="Theme"><Segments label="Theme" value={app.prefs.theme || 'dark'} onChange={v => app.setPrefs({ theme: v })} options={[['dark', 'Black'], ['light', 'White'], ['system', 'Match Windows']]} /></Row>
      <label className="set-row"><p><b>Moving background</b></p><input type="checkbox" className="onoff" checked={app.prefs.motion !== 'off'} onChange={e => app.setPrefs({ motion: e.target.checked ? 'on' : 'off' })} /></label></section>
    {app.items.some(r => r[A.folder]) && <section><h2>Photos from folders</h2><MixChoice app={app} /></section>}
    {came.length > 0 && <section><h2>Imported folders</h2><p>Their photos are in {NAME}. The originals still take up space here until you remove them.</p>{came.map(f => <Row key={f.key} t={f.name} d={`${files(f.n)}, ${f.path}`}><button className="btn" disabled={!!app.job} onClick={() => app.clearFolder(f.key)}>Remove originals</button></Row>)}</section>}
    <section><h2>Snapchat</h2><p>Copy your Snapchat Memories to this laptop, then free up space there.</p><div className="row"><button className="btn" onClick={app.importSnaps}>Copy my snaps</button></div></section>
    <section><h2>People</h2><ul className="people">{app.people.map(p => <Person key={p.id} p={p} app={app} />)}</ul></section>
    <details className="set-more"><summary>More</summary>
      <Row t="Check the library folder" d="Finds files that were added or removed outside this app"><button className="btn" disabled={!!app.job} onClick={scan}>Check</button></Row>
      <h3>History</h3>{log.length ? <ul className="history">{log.map(x => <li key={x.k}><span>{shortDay(x.at)}, {x.at.slice(11, 16)}</span><span>{x.t}</span><b>{size(x.b)}</b></li>)}</ul> : <p>Backups and clean-ups will be listed here.</p>}
      <h3>Keyboard</h3><dl className="keys"><dt>/</dt><dd>Search</dd><dt>Ctrl A</dt><dd>Select all</dd><dt>Delete</dt><dd>Move to trash</dd><dt>← →</dt><dd>Previous and next photo</dd><dt>F</dt><dd>Favourite the open photo</dd><dt>I</dt><dd>Photo details</dd><dt>S</dt><dd>Share the open photo</dd><dt>Space</dt><dd>Pause the slideshow</dd></dl></details>
    <p className="hint">{NAME} {app.version}. Works offline and collects nothing.</p></div></section>;
}

function Person({ p, app }) {
  const [name, setName] = useState(p.name); useEffect(() => setName(p.name), [p.name]);
  const save = async x => { try { await call('savePerson', { id: p.id, name: name.trim() || p.name, ...x }); await app.refreshPeople(); } catch (e) { app.toast(e.message); setName(p.name); } };
  return <li><Face p={p} s={34} /><input aria-label="Name" value={name} maxLength="40" onChange={e => setName(e.target.value)} onBlur={() => name.trim() !== p.name && save()} onKeyDown={e => e.key === 'Enter' && e.target.blur()} /><span className="swatches" role="radiogroup" aria-label={`Colour for ${p.name}`}>{COLORS.map((c, i) => <button key={c} role="radio" aria-checked={(p.color || COLORS[(p.id - 1) % 5]) === c} aria-label={`Colour ${i + 1}`} style={{ background: c }} onClick={() => save({ color: c })} />)}</span><small>{files(p.count)}{p.shared ? '' : ', shown only under this name'}</small></li>;
}
function Rail({ nav, page, onGo, live }) {
  const ref = useRef(), [m, setM] = useState(null), at = { favourites: 'albums', hidden: 'albums', trash: 'albums', today: 'photos' }[page] || page;
  useEffect(() => { const f = () => { const b = ref.current?.querySelector('[aria-current]'); setM(b ? [b.offsetLeft, b.offsetWidth] : null); }; f(); document.fonts?.ready.then(f); addEventListener('resize', f); return () => removeEventListener('resize', f); }, [at, live]);
  return <><div className="brand">{NAME}</div><nav className="rail" aria-label="Main" ref={ref}>
    {m && <i className="rail-mark" style={{ transform: `translateX(${m[0]}px)`, width: m[1] }} />}{nav.map(([k, t, i]) => <button key={k} aria-current={at === k ? 'page' : undefined} onClick={() => onGo(k)}><Icon n={i} s={20} /><span>{t}</span>{k === 'backup' && live && <em aria-label="Copying" />}</button>)}</nav></>;
}
// Light on the glass follows the pointer.
function useGlint() {
  useEffect(() => { let raf = 0, x = 0, y = 0; const f = e => { x = e.clientX; y = e.clientY; raf ||= requestAnimationFrame(() => { raf = 0; for (const el of document.querySelectorAll('.rail,.home-panel,.home .notice,.choice')) { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${x - r.x}px`); el.style.setProperty('--my', `${y - r.y}px`); } }); }; addEventListener('pointermove', f, { passive: true }); return () => { removeEventListener('pointermove', f); cancelAnimationFrame(raf); }; }, []);
}

// Looks at new photos for Create ahead of time, in a page nobody sees. It goes away when it is done, and comes back after new photos.
function Early({ n, quiet }) {
  const [on, setOn] = useState(false), done = useRef(0), f = useRef(); useEffect(() => { if (quiet || !n || done.current === n) { setOn(false); return; } const t = setTimeout(() => setOn(true), 5000), end = e => { if (e.origin === 'vault://create' && e.source === f.current?.contentWindow && 'looked' in e.data) { done.current = n; setOn(false); } }; addEventListener('message', end); return () => { clearTimeout(t); removeEventListener('message', end); }; }, [n, quiet]);
  return on ? <iframe ref={f} className="unseen" aria-hidden="true" tabIndex={-1} title="" src="vault://create/early.html" /> : null;
}

// The photo dump editor. It stays open behind other pages while it is still making a video.
function Studio({ app }) {
  const on = app.page === 'create', [busy, setBusy] = useState(false), ref = useRef(), src = useRef(''), glow = glowOf(app.prefs)[0], ids = [...new Set(app.open.map(r => r[A.person]))].join();
  if (on && !src.current) src.current = `vault://create/index.html?a=${glow.slice(1)}&who=${app.people.length > 1 ? ids : ''}&about=${app.about.current || ''}`; if (!on && !busy) src.current = ''; if (on) app.about.current = '';
  useEffect(() => { const f = e => { if (e.origin !== 'vault://create' || e.source !== ref.current?.contentWindow) return; if ('busy' in e.data) setBusy(!!e.data.busy); if (e.data.saved && pageNow.current !== 'create') app.toast('Your video is ready in Pictures, Dumpy.'); }; addEventListener('message', f); return () => removeEventListener('message', f); }, []);
  const pageNow = useRef(); pageNow.current = app.page; useEffect(() => { ref.current?.contentWindow?.postMessage({ glow }, 'vault://create'); }, [glow]);
  // The editor is a program of its own. When the laptop has no memory left Windows ends it, and it would stay behind as a grey area.
  const [low, setLow] = useState(0), [ended, setEnded] = useState(false), [turn, setTurn] = useState(0), open = !!src.current;
  useEffect(() => { if (!open || ended) return; let gone = false; const look = () => call('studio').then(s => { if (gone) return; setLow(s.left < 400 ? Math.max(1, s.left) : 0); if (s.alive === false) { setEnded(true); setBusy(false); if (pageNow.current !== 'create') app.toast('Create stopped because the laptop ran out of memory.'); } }, () => {}); look(); const t = setInterval(look, 2500); return () => { gone = true; clearInterval(t); }; }, [open, ended, turn]);
  if (!open) return null; if (ended) return on ? <div className="studio-ended"><h2>The laptop ran out of memory</h2><p>Windows had to stop Create. Your photos are not affected. Close programs you are not using, browser tabs first, then open it again.</p>{low > 0 && <p className="hint">{low} MB left. Create needs about 400 MB.</p>}<button className="btn primary big" onClick={() => { setEnded(false); setTurn(turn + 1); }}>Open Create again</button></div> : null;
  return <><iframe key={turn} ref={ref} className="studio" title="Create" src={src.current} data-on={on || undefined} inert={!on} allow="screen-wake-lock; microphone" />{on && low > 0 && <p className="low" role="status">Only {low} MB of memory left on this laptop. Close some programs or browser tabs, or Create may stop.</p>}</>;
}

function App() {
  const [st, setSt] = useState(null), [page, setPage] = useState('backup'), [items, setItems] = useState([]), [albums, setAlbums] = useState([]), [devices, setDevices] = useState([]), [phone, setPhone] = useState(null), [scan, setScan] = useState(null), [job, setJob] = useState(null), [prefs, setP] = useState({}), [note, setNote] = useState(null), [pick, setPick] = useState(null), [work, setWork] = useState(null), [full, setFull] = useState(false), [done, setDone] = useState(null), [cleaned, setCleaned] = useState(null), [phones, setPhones] = useState([]), [people, setPeople] = useState([]), [person, setPerson] = useState(0), [adding, setAdding] = useState(false), [folder, setFolder] = useState(null), [outcome, setOutcome] = useState(null), [dating, setDating] = useState(null), [tag, setTag] = useState(null), [clearing, setClearing] = useState(false), [snapping, setSnapping] = useState(false), [freeing, setFreeing] = useState(null), [setup, setSetup] = useState(null), [fixing, setFixing] = useState(null), [explore, setExplore] = useState(false), [year, setYear] = useState(''), [story, setStory] = useState(null), [within, setWithin] = useState(false), [gaze, setGaze] = useState(null), exploring = useRef(false), globe = useRef(null), wantFull = useRef(false), workRef = useRef(null); workRef.current = work; exploring.current = explore; const pageRef = useRef(page); pageRef.current = page; const fullRef = useRef(full); fullRef.current = full; const timer = useRef(), noteTimer = useRef();
  // The way through the pages, for the back and forward buttons of a mouse.
  const way = useRef({ l: ['backup'], i: 0 }), go = useCallback(p => { const w = way.current; if (w.l[w.i] !== p) { w.l = [...w.l.slice(0, w.i + 1), p].slice(-50); w.i = w.l.length - 1; } setPage(p); }, []);
  const [asking, setAsking] = useState(null), turned = useRef(0), turn = useCallback(d => {
    if (Date.now() - turned.current < 250) return; turned.current = Date.now(); // some mice report one press twice
    const top = document.querySelector('dialog[open]') || document.querySelector('.story,.slideshow,.viewer,.unrolled,.explore,.studio-open');
    if (top) { if (d < 0) top.matches('dialog') ? top.dispatchEvent(new Event('cancel', { cancelable: true })) : dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); return; }
    if (d < 0 && !dispatchEvent(new CustomEvent('goback', { cancelable: true }))) return; const w = way.current, n = w.i + d; if (n >= 0 && n < w.l.length) { w.i = n; setPage(w.l[n]); }
  }, []);
  useEffect(() => { const m = e => { if (e.button !== 3 && e.button !== 4) return; e.preventDefault(); if (e.type === 'mouseup') turn(e.button === 3 ? -1 : 1); }; addEventListener('mouseup', m); addEventListener('mousedown', m); return () => { removeEventListener('mouseup', m); removeEventListener('mousedown', m); }; }, []);
  const [loaded, setLoaded] = useState(false), reload = useCallback(() => Promise.all([call('timeline').then(setItems), call('albums').then(setAlbums), call('people').then(setPeople)]).catch(() => {}).finally(() => setLoaded(true)), []);
  const start = useCallback(async () => { const s = await call('state'); applyLook(s.prefs); setSt(s); setP(s.prefs); setDevices(s.devices); setPhones(s.phones); setPeople(s.people); if (s.ready) reload(); }, []); useEffect(() => { start(); }, []);
  useEvent(m => { if (m.type === 'mouse') turn(m.data); if (m.type === 'made') setSharing({ made: m.data }); if (m.type === 'devices') setDevices(m.data); if (m.type === 'phones') watch(m.data); if (m.type === 'backedUp') { setDone(m.data.status === 'done' && !m.data.copied && !m.data.failed.length ? null : { ...m.data, copied: m.data.copied || 0 }); if (m.data.copied && pageRef.current !== 'backup') toast(`Backup finished. ${files(m.data.copied)} copied.`); } if (m.type === 'scan') setWork(w => w?.auto ? { ...w, look: m.data } : w); if (m.type === 'thumb' || m.type === 'changed') { if (!timer.current) timer.current = setTimeout(() => { timer.current = null; reload(); }, m.type === 'changed' ? 50 : job && items.length > 1500 ? 12000 : 1200); }
    if (m.type === 'import' || m.type === 'clean') setWork(w => w && { ...w, phase: m.type, p: m.data }); });
  useEffect(() => { applyLook(prefs); }, [prefs]); const [intro, setIntro] = useState('gather');
  useEffect(() => { if (st?.ready && intro === 'in') { const t = setTimeout(() => setIntro(''), 1600); return () => clearTimeout(t); } }, [st?.ready, intro]); useGlint();
  // Backups that start by themselves run in the main process; the screens only follow along.
  const watch = rows => {
    setPhones(rows); const r = rows.find(p => p.running), w = workRef.current;
    if (r && !w) { setDone(null); setJob('import'); setWork(workRef.current = { kind: 'backup', phase: 'import', p: null, auto: true, key: r.key }); if (wantFull.current) { wantFull.current = false; setFull(true); } }
    else if (!r && w?.auto) { workRef.current = null; setWork(null); setJob(null); setFull(false); reload(); if (scanRef.current?.key === w.key) appRef.current.p.load(w.key); }
  };
  // Everyone's view leaves out people who have not agreed to it; picking a name shows that person alone.
  const visible = useMemo(() => { if (people.length < 2) return items; const ok = new Set(people.filter(p => p.shared).map(p => p.id)); return items.filter(r => person ? r[A.person] === person : ok.has(r[A.person])); }, [items, people, person]);
  // Photos that do not say when they were taken stay out of everything that goes by date.
  // Photos that came from a folder join the others, wait in No date, or stay apart: the person decides.
  const mix = prefs.mix || 'dated', alone = mix === 'apart', shown = useMemo(() => visible.filter(r => alone ? !r[A.folder] && !r[A.undated] : !r[A.undated] || (mix === 'all' && r[A.folder])), [visible, mix]), imported = useMemo(() => alone ? visible.filter(r => r[A.folder]) : [], [visible, mix]);
  // What the app may show by itself: on the globe, in stories, in the year. Hidden photos stay in Photos.
  // The globe and the stories on Home show everyone, whoever's name is chosen in Photos. Someone who keeps their photos to themselves is left out.
  const world = useMemo(() => { const ok = people.length > 1 && new Set(people.filter(p => p.shared).map(p => p.id)); return items.filter(r => (!ok || ok.has(r[A.person])) && !r[A.hidden] && (alone ? !r[A.folder] && !r[A.undated] : !r[A.undated] || (mix === 'all' && r[A.folder]))); }, [items, people, mix]);
  const free = useMemo(() => shown.filter(r => !r[A.hidden]), [shown]), year4 = useMemo(() => yearOf(free), [free, new Date().getDate()]), [rolled, setRolled] = useState(null);
  const undated = useMemo(() => visible.filter(r => r[A.undated]).sort((a, b) => a[A.from].localeCompare(b[A.from], undefined, { numeric: true }) || a[A.name].localeCompare(b[A.name], undefined, { numeric: true })), [visible]);
  const about = useRef(''), appRef = useRef(), scanRef = useRef(); scanRef.current = scan;
  const toast = (text, undo) => { setNote({ text, undo }); clearTimeout(noteTimer.current); noteTimer.current = setTimeout(() => setNote(null), 6000); };
  const [sharing, setSharing] = useState(null);
  const app = { visible, openTag: t => { setTag(t); go('folder'); }, about, sharing: !!sharing, share: rows => rows.length && setSharing({ rows }), create: what => { about.current = what || ''; go('create'); }, page, items, shown, open: free, world, year: year4, unroll: () => setRolled(year4), imported, undated, setDate: setDating, importFolder: async () => { try { const f = await call('pickImport'); if (f) setFolder(f); } catch (e) { toast(e.message); } }, albums, devices, phones, people, work, phone, setPhone, scan, setScan, job, setJob, prefs, version: st?.version, root: st?.root, free: st?.free || 0, refreshState: async () => { const s = await call('state'); setSt(s); await reload(); }, go, reload, toast, setPrefs: async p => setP(await call('prefs', p)), pickAlbum: setPick, done, covered: !!work && full, openWork: () => setFull(true), explore: () => setExplore('full'), openStory: (list, id, from) => setStory({ list, id, from }), addPhone: () => setAdding(true), importSnaps: () => setSnapping(true), clearFolder: setClearing, fix: setFixing, refreshPeople: () => call('people').then(setPeople),
    favorite: async (ids, on) => { const s = new Set(ids); setItems(o => o.map(r => s.has(r[A.id]) ? Object.assign([...r], { [A.fav]: on ? 1 : 0 }) : r)); await call('favorite', ids, on); },
    hide: async (ids, on) => { const s = new Set(ids); setItems(o => o.map(r => { if (!s.has(r[A.id])) return r; const n = [...r]; for (let i = n.length; i < A.hidden; i++) n[i] = 0; n[A.hidden] = on ? 1 : 0; return n; })); await call('hide', ids, on); toast(on ? `${ids.length === 1 ? 'Hidden' : `${files(ids.length)} hidden`} from the globe, stories and videos` : 'Shown everywhere again', on ? async () => { await call('hide', ids, false); reload(); setNote(null); } : undefined); },
    // jobs: [[ids, '2019-05-12', '2019-05', '2019' or null for the date of the file]]
    date: async jobs => { const was = []; for (const [ids, day] of jobs) was.push(...await call('setDate', ids, day)); await reload(); const n = jobs.reduce((k, j) => k + j[0].length, 0); toast(`Date set for ${files(n)}`, async () => { await call('undoDate', was); reload(); setNote(null); }); },
    trash: (ids, then) => { if (ids.length) call('onlyHere', ids).then(only => setAsking({ ids, then, only }), e => toast(e.message)); }, trashNow: async ids => { const s = new Set(ids); setItems(o => o.filter(r => !s.has(r[A.id]))); await call('trash', ids); reload(); toast(`${files(ids.length)} in Trash for 30 days`, async () => { await call('restore', ids); reload(); setNote(null); }); }, fromAlbum: async (a, ids) => { await call('removeFromAlbum', a, ids); reload(); } };
  app.p = usePhone(app); app.moments = useMoments(app.p.device?.key);
  appRef.current = app;
  // The one way to back up a phone from any screen. A new phone is set up first.
  app.backup = key => { const row = phones.find(p => p.key === key), folder = devices.some(d => d.key === key && d.folder && !d.sample); if (job) return; if (folder || (!row?.last && !row?.plan)) setSetup(key); else app.begin(key); };
  app.begin = async key => {
    const { p } = app, skip = new Set(phones.find(x => x.key === key)?.skip || []), what = phones.find(x => x.key === key)?.what, fresh = r => r.items.filter(i => i.state === 'new' && !skip.has(i.folder) && wants(what, i.kind === 'video', i.size)).map(i => i.id);
    try {
      if (p.scanning?.key === key) return await app.startBackup({ key, stream: true });
      if (scan?.key === key && !scan.old && !scan.error && !key.startsWith('wifi:') && fresh(scan).length) return await app.startBackup({ key, list: fresh(scan) });
      if (key.startsWith('folder:') && !phones.some(x => x.key === key)) { const r = await p.run(key); if (r) await app.startBackup({ key, list: fresh(r) }); return; }
      wantFull.current = !phones.find(x => x.key === key)?.last; await call('backupNow', key);
    } catch (e) { wantFull.current = false; toast(e.message); }
  };
  // Copying and deleting also belong to the app, so any screen can be open meanwhile.
  const finish = async () => { setWork(null); setJob(null); setFull(false); await reload(); await app.p.refresh().catch(() => {}); };
  app.startBackup = async ({ key, list = [], stream, quietly }) => {
    setDone(null); setJob('import'); setWork({ kind: 'backup', phase: 'import', p: null, key }); setFull(!quietly); let r;
    try { r = await call('import', key, list, { stream }); } catch (e) { r = { status: 'error', error: e.message, failed: [] }; }
    setDone(r); if (fullRef.current) go('backup'); else if (pageRef.current !== 'backup') toast(r.status === 'done' ? `Backup finished. ${files(r.copied)} copied.` : r.status === 'paused' ? 'Backup paused. Everything copied so far is saved.' : 'The backup stopped. Open Home to continue.'); await finish();
  };
  app.startImport = async (who, name, snap) => {
    setDone(null); setJob('import'); setWork({ kind: 'backup', phase: 'import', p: null, folder: name }); setFull(true); let r;
    try { r = await (snap ? call('importSnap', who) : call('importFolder', who)); } catch (e) { r = { snap, status: 'error', error: e.message, copied: 0, undated: 0, duplicates: 0, failed: [] }; } await finish(); setOutcome(r);
    // Photos nobody has shared are hidden under Everyone, so show their owner's.
    if (r.owner) { const o = (await call('people')).find(p => p.id === r.owner); setPerson(was => was ? r.owner : o?.shared ? 0 : r.owner); }
  };
  app.startClean = async ({ key, list, fresh }) => {
    setJob('clean'); setWork({ kind: 'clean', phase: fresh.length ? 'import' : 'clean', p: null }); setFull(true);
    try {
      let imp = null; if (fresh.length) imp = await call('import', key, fresh, { restore: true, quiet: true });
      if (imp && imp.status !== 'done') setCleaned({ stopped: imp.status, error: imp.error, deleted: 0, bytes: 0, kept: [] });
      else { setWork(w => ({ ...w, phase: 'clean', p: null })); setCleaned({ ...(await call('clean', key, list)), imported: imp?.copied }); }
    } catch (e) { setCleaned({ stopped: 'error', error: e.message, deleted: 0, bytes: 0, kept: [] }); } finally { await finish(); }
  };
  // Fireworks for a finished backup, and all through New Year's Eve and New Year's Day.
  useEffect(() => { const f = () => { const d = new Date(), k = (d.getMonth() + 1) * 100 + d.getDate(); globe.current?.party(k === 1231 || k === 101); }; f(); const t = setInterval(f, 30000), u = setTimeout(f, 3000); return () => { clearInterval(t); clearTimeout(u); }; }, []);
  useEffect(() => { if (done?.status === 'done' && done.copied && page === 'backup') { const t = setTimeout(() => globe.current?.cheer(7), 700); return () => clearTimeout(t); } }, [done]);
  const leaveGlobe = () => { exploring.current = false; setExplore(false); setYear(''); };
  const front = page === 'backup' && !explore && !story && !rolled && !intro && !work && !adding && !setup && !snapping && !folder && !outcome && !sharing && !p0(app) && loaded, [invite, answer] = useInvite({ year: year4, ready: front, home: page === 'backup', prefs, setPrefs: app.setPrefs });
  if (!st) return null; if (!st.ready) return <Welcome st={st} done={start} />;
  const nav = [['backup', 'Home', 'globe'], ['clean', 'Free up space', 'clean'], ['photos', 'Photos', 'photos'], ...(undated.length || page === 'undated' ? [['undated', 'No date', 'undated']] : []), ...(imported.length || page === 'imported' ? [['imported', 'Imported', 'folder']] : []), ['albums', 'Albums', 'album'], ['create', 'Create', 'create'], ['settings', 'Settings', 'settings']];
  const who = people.length > 1 && <div className="who" role="radiogroup" aria-label="Whose photos">{[{ id: 0, name: 'Everyone' }, ...people].map(p => <button key={p.id} role="radio" aria-checked={person === p.id} onClick={() => setPerson(p.id)}>{p.id > 0 && <Face p={p} s={22} />}{p.name}</button>)}</div>;
  const scenePage = explore ? 'explore' : work && full ? 'work' : page, home = scenePage === 'backup' || explore;
  return <div className={intro && page === 'backup' ? `app intro ${intro}` : 'app'} data-page={explore ? 'explore' : page} data-story={story ? '' : undefined}><Scene api={globe} items={world} year={explore ? year : ''} live={home && !story && !rolled} page={scenePage} prefs={prefs} arrivals={people.every(p => p.shared) ? app.moments.strip : []} onOpen={(id, from) => { globe.current?.hide(id); setStory({ id, from }); }} onGaze={setGaze}
      onInside={v => { setWithin(v); if (v && !exploring.current) setExplore('dive'); else if (!v && exploring.current === 'dive') leaveGlobe(); }} />{intro === 'gather' && page === 'backup' && loaded && <Opening items={world} onEnd={skip => { if (skip) globe.current?.skip(); setIntro('in'); }} />}<div className="drag" /><Rail nav={nav} page={page} live={job === 'import'} onGo={k => { go(k); setFull(false); }} />
    <Studio app={app} /><Early n={items.length} quiet={!!work || !!intro || page === 'create'} />
    <main><div className="page">{page === 'clean' && <Clean app={app} />}{page === 'backup' && <Backup app={app} />}
      {page === 'photos' && <Gallery key="p" app={app} title="Photos" list={shown} tools={<button className="btn quiet" onClick={app.importFolder} title="Import a folder"><Icon n="folder" s={18} /><span className="wide">Import a folder</span></button>} top={who && <div className="under-bar">{who}</div>} empty={<><h2>Your library is empty</h2><p>Connect your phone and back it up to see your photos here.</p><div className="row"><button className="btn primary" onClick={() => go('backup')}>Go to Home</button><button className="btn" onClick={app.importFolder}>Import a folder</button></div></>} />}
      {page === 'undated' && <Review app={app} list={undated} who={who} />}
      {page === 'folder' && <Gallery key={'d' + tag} app={app} title={tag} tools={<button className="btn quiet" onClick={() => go('albums')}><Icon n="left" s={18} />Albums</button>} list={visible.filter(r => hasTag(r, tag))} empty={<><h2>Nothing here any more</h2><p>The photos from this folder were moved to the trash.</p></>} />}
      {page === 'imported' && <Gallery key="i" app={app} title="Imported" list={imported} empty={<><h2>Nothing imported yet</h2><p>Photos you import from a folder will be here.</p><button className="btn primary" onClick={app.importFolder}>Import a folder</button></>} tools={<button className="btn quiet" onClick={app.importFolder}><Icon n="folder" s={18} />Import a folder</button>} />}
      {page === 'hidden' && <Gallery key="h" app={app} title="Hidden" tools={<button className="btn quiet" onClick={() => go('albums')}><Icon n="left" s={18} />Albums</button>} list={visible.filter(r => r[A.hidden])} empty={<><h2>Nothing is hidden</h2><p>Hidden photos stay in Photos. They do not show on the globe, in stories or in videos.</p></>} />}
      {page === 'favourites' && <Gallery key="f" app={app} title="Favourites" tools={<button className="btn quiet" onClick={() => go('albums')}><Icon n="left" s={18} />Albums</button>} list={visible.filter(r => r[A.fav])} empty={<><h2>No favourites yet</h2><p>Open a photo and press F, or use the heart.</p></>} />}
      {page === 'albums' && <Albums app={app} />}{page === 'trash' && <Trash app={app} />}{page === 'settings' && <Settings app={app} />}</div>
      {work && full && <div className="worklayer"><Stage app={app} work={work} scanning={app.p.scanning} onMinimise={() => setFull(false)} /></div>}
      {work ? !full && !(page === 'backup' && work.kind === 'backup') && <Dock app={app} work={work} onOpen={() => setFull(true)} /> : app.p.scanning && page !== 'clean' && page !== 'backup' && <Dock app={app} scanning={app.p.scanning} onOpen={() => go('clean')} />}</main>
    {explore && <Explore items={world} year={year} setYear={setYear} busy={!!story} full={explore === 'full'} within={within} gaze={gaze != null ? items.find(r => r[A.id] === gaze) : null} globe={globe} onClose={() => { leaveGlobe(); globe.current?.inside(false); }} />}
    {story && <Story app={app} list={story.list || (explore && year ? world.filter(r => r[A.at].startsWith(year)) : world)} id={story.id} from={story.from} spot={id => { if (story.list) return story.from; globe.current?.hide(id); return globe.current?.spot(id); }} onReady={() => globe.current?.run(false)} onLeave={() => globe.current?.run(true)} onClose={() => { globe.current?.hide(null); setStory(null); }} />}
    {invite && <Invite kind={invite} year={year4} list={free} onNo={() => answer()} onYes={() => answer(() => invite === 'unrolled' ? setRolled(year4) : app.create('recap:' + year4))} />}
    {rolled && <Unrolled list={free} year={rolled} spots={async y => { const r = await call('spots', y), ok = new Set(free.map(x => x[A.id])); return { ...r, spots: r.spots.filter(x => ok.has(x[0])) }; }} onSave={async (name, how, data) => { try { const f = await call('picture', name, how, data); if (how === 'share') setSharing({ made: [f] }); else toast('Saved in Pictures, Dumpy'); } catch (e) { toast(e.message); } }} onClose={() => setRolled(null)} />}
    {sharing && <Share what={sharing} onClose={() => setSharing(null)} />}
    {adding && <AddPhone app={app} onClose={() => setAdding(false)} onReady={k => { setAdding(false); setSetup(k); }} />}{folder && <ImportFolder app={app} folder={folder} onClose={() => setFolder(null)} onStart={who => app.startImport(who, folder.name)} onClear={() => setClearing(true)} />}{snapping && <SnapImport app={app} onClose={() => setSnapping(false)} onStart={captions => app.startImport(captions, 'Snapchat', true)} onFree={setFreeing} />}{freeing && <SnapFree app={app} who={freeing} onClose={() => setFreeing(null)} onImport={() => setSnapping(true)} />}{outcome?.snap && <Snapped app={app} r={outcome} onClose={() => setOutcome(null)} onFree={setFreeing} />}{outcome && !outcome.snap && <Imported app={app} r={outcome} onClose={() => setOutcome(null)} onClear={() => setClearing(true)} />}{clearing && <Originals app={app} from={clearing === true ? null : clearing} onClose={() => setClearing(false)} />}{dating && <SetDate app={app} {...dating} onClose={() => setDating(null)} />}{setup && <Setup app={app} phoneKey={setup} onClose={() => setSetup(null)} />}{fixing && <Fix app={app} p={fixing} onClose={() => setFixing(null)} />}{cleaned && <Report r={cleaned} onClose={() => setCleaned(null)} />}
    {asking && <Dialog title={`Delete ${asking.ids.length === 1 ? items.find(r => r[A.id] === asking.ids[0])?.[A.video] ? 'this video' : 'this photo' : files(asking.ids.length)} from this laptop?`} onClose={() => setAsking(null)}><p>Only the copy on this laptop goes. Nothing on your phone is deleted.</p><p>It waits in Trash for 30 days, in Albums, so you can bring it back.</p>{asking.only > 0 && <p className="warn">{asking.ids.length === 1 ? 'This one was' : `${num(asking.only)} of these ${asking.only === 1 ? 'was' : 'were'}`} already deleted from the phone or its folder, so this may be the last copy. {asking.only === 1 ? 'It stays' : 'They stay'} in Trash until you empty it.</p>}<div className="dialog-actions"><button className="btn" autoFocus onClick={() => setAsking(null)}>Keep</button><button className="btn danger" onClick={() => { asking.then?.(); app.trashNow(asking.ids); setAsking(null); }}>Delete</button></div></Dialog>}
    {pick && <AlbumPicker app={app} ids={pick} onClose={() => setPick(null)} />}{note && <div className="toast" role="status">{note.text}{note.undo && <button onClick={note.undo}>Undo</button>}</div>}</div>;
}
createRoot(document.getElementById('root')).render(<App />);
