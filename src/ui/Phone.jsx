import { useEffect, useMemo, useRef, useState } from 'react';
import { call, Count, Dialog, Icon, Segments, files, monthsAgo, num, shortDay, size, useEvent, useSize } from './lib.jsx';
import { PhonePreview, Stage } from './Work.jsx';

// Shows where copies are saved on this laptop, and lets the person change it.
export function SaveTo({ app, need, onChanged }) {
  const change = async () => { try { if (await call('chooseLibrary')) { await app.refreshState(); await onChanged(); } } catch (e) { app.toast(e.message); } };
  return <><div className="saveto"><Icon n="folder" /><div><b>{app.root}</b><small className={need > app.free ? 'warn' : ''}>{size(app.free)} free on this drive{need > app.free ? `, but ${size(need)} is needed` : ''}</small></div><button className="btn" onClick={change}>Change</button></div>
    {app.items.length > 0 && <p className="hint">Photos shows one folder at a time. If you change it, the {files(app.items.length)} already here stay where they are.</p>}</>;
}

export function ConnectGuide({ app }) {
  const locked = app.devices.find(d => !d.ready && !d.wifi), blocked = app.devices.find(d => d.wifi && d.problem), away = app.phones.filter(p => p.last && !p.here);
  return <div className="empty connect"><Icon n="phone" s={44} /><h2>{locked ? `Unlock ${locked.name}` : away.length ? `${away[0].name || 'Your phone'} is away` : 'Connect a phone first'}</h2>
    <p>{locked ? 'The laptop can see it, but its storage is still closed. Unlock it, and on Android choose File transfer in the USB notification.' : away.length ? 'Space can be freed only while the phone is here, because every copy is checked again first. Bring it onto the same Wi-Fi or plug it in.' : 'Once a phone is connected, you can see what fills it up and clear what is already safe here.'}</p>{blocked && <p className="warn">{blocked.name}: {blocked.problem}</p>}
    <button className="btn primary" onClick={app.addPhone}><Icon n="plus" s={18} />Add a phone</button></div>;
}

// One phone, one scan, shared by every screen. It lives in the app itself, so changing screens never stops it.
export function usePhone(app) {
  const { devices, phone, setPhone, scan, setScan, toast } = app;
  const [scanning, setScanning] = useState(null), busy = useRef(null);
  const ready = devices.filter(d => d.ready), device = ready.find(d => d.key === phone) || ready[0];
  const run = async key => {
    if (busy.current) return null; busy.current = key; const old = await call('remembered', key).catch(() => null);
    setScanning({ key, count: 0, since: Date.now(), expect: old?.items.length || 0 });
    if (old) setScan({ key, ...old, old: true });
    try { const r = await call('scan', key); setScan({ key, ...r }); return r; }
    catch (e) { const why = e.message === 'STOPPED' ? 'You stopped it before every folder was checked.' : e.message; if (!old) setScan({ key, items: [], error: why }); else if (e.message !== 'STOPPED') toast(`${why} Showing the last scan.`); }
    finally { busy.current = null; setScanning(null); }
  };
  // A phone that backs up by itself, or comes over Wi-Fi, is looked at on its own schedule; here the last look is enough.
  const row = device && app.phones.find(x => x.key === device.key), calmly = device && (device.wifi || (row?.last && row.plan && row.plan.mode !== 'off'));
  const load = async key => { const o = await call('remembered', key).catch(() => null); if (o) setScan({ key, ...o, old: Date.now() - new Date(o.at) > 6e5 }); return o; };
  useEffect(() => { if (!device || scan?.key === device.key || scanning || app.job) return; let on = true; (calmly ? load(device.key) : Promise.resolve(null)).then(o => { if (on && !o && (!calmly || app.page === 'clean')) run(device.key); }); return () => { on = false; }; }, [device?.key, app.job, scanning, app.page]);
  useEvent(m => { if (m.type === 'scan') setScanning(s => s && { ...s, ...m.data }); });
  const refresh = async () => { const key = scanKey.current; if (!key) return; const s = new Map((await call('phoneStates', key)).map(x => [x[0], x])); setScan(o => ({ ...o, items: o.items.filter(i => s.has(i.id)).map(i => ({ ...i, state: s.get(i.id)[1], mediaId: s.get(i.id)[2] })) })); };
  const scanKey = useRef(null); scanKey.current = scan?.key;
  const onFolder = async () => { try { const k = await call('addFolder'); if (k) setPhone(k); } catch (e) { toast(e.message); } };
  const mine = device && scan?.key === device.key ? scan : null;
  return { device, ready, scanning, run, load, refresh, onFolder, items: mine?.items || null, error: mine?.error || null, failedFolders: mine?.failedFolders, at: mine?.at, old: mine?.old };
}
export function PhoneBar({ p, app, children }) {
  return <header className="bar"><h1>Free up space{p.ready.length > 1 ? ' on' : ` on ${p.device.name}`}</h1>
    {p.ready.length > 1 ? <select className="phone-pick" aria-label="Phone" value={p.device.key} disabled={!!app.job || !!p.scanning} onChange={e => app.setPhone(e.target.value)}>{p.ready.map(d => <option key={d.key} value={d.key}>{d.name}</option>)}</select> : null}
    {children}
    <button className="btn quiet" disabled={!!p.scanning || !!app.job} onClick={() => p.run(p.device.key)}><Icon n="restore" s={18} />{p.scanning ? 'Checking for changes' : 'Scan again'}</button>
  </header>;
}
// First scan of a phone: nothing to show yet, so show the photos as they are found and offer to start copying.
export function Scanning({ app, onMinimise }) {
  const { p } = app, s = p.scanning;
  if (app.covered) return null;
  return <Stage app={app} scanning={s} onMinimise={onMinimise}><button className="btn primary" disabled={!s.count || !!app.job} onClick={() => app.backup(s.key)}><Icon n="backup" s={18} />Start copying now</button><button className="btn ghost" onClick={() => call('stop', 'scan')}>Stop scan</button></Stage>;
}
export function ScanError({ p }) { return <div className="empty"><h2>The scan stopped</h2><p>{p.error}</p><button className="btn primary" onClick={() => p.run(p.device.key)}>Scan again</button></div>; }

function squarify(items, W, H) {
  const total = items.reduce((s, i) => s + i.size, 0), out = []; if (!total || W < 10 || H < 10) return out;
  // Gentle compression keeps small files clickable while big ones still dominate.
  const area = items.map(i => (i.size / total) ** 0.8), k = W * H / area.reduce((a, b) => a + b, 0);
  let list = items.map((it, i) => ({ it, a: area[i] * k })), x = 0, y = 0, w = W, h = H;
  const worst = (r, s, side) => Math.max(...r.map(c => Math.max(side * side * c.a / (s * s), s * s / (side * side * c.a))));
  while (list.length) {
    const side = Math.min(w, h); let row = [], sum = 0;
    while (list.length) { const n = list[0]; if (row.length && worst([...row, n], sum + n.a, side) > worst(row, sum, side)) break; row.push(n); sum += n.a; list = list.slice(1); }
    const t = sum / side; let o = 0;
    for (const c of row) { const l = c.a / t; out.push(w >= h ? { it: c.it, x, y: y + o, w: t, h: l } : { it: c.it, x: x + o, y, w: l, h: t }); o += l; }
    if (w >= h) { x += t; w -= t; } else { y += t; h -= t; }
  }
  return out;
}
function SizeMap({ items, off, toggle, look, device, live }) {
  const [ref, s] = useSize(), shown = items.slice(0, 48);
  const tiles = useMemo(() => squarify(shown, s.w, s.h), [items, s.w, s.h]);
  return <div className="sizemap" ref={ref}>{tiles.map(t => { const kept = off.has(t.it.id), video = t.it.kind === 'video', room = t.w > 64 && t.h > 64; return <div key={t.it.id} className="tile" data-kept={kept || undefined} style={{ left: t.x, top: t.y, width: t.w - 4, height: t.h - 4 }}>
    <button className="tile-pick" aria-pressed={!kept} disabled={!live} title={`${t.it.name}, ${size(t.it.size)}, ${shortDay(t.it.at)}`} aria-label={`${t.it.name}, ${size(t.it.size)}`} onClick={() => toggle(t.it.id)} onDoubleClick={() => look(t.it)}>
      <img src={`vault://phone/${encodeURIComponent(device)}/${t.it.id}`} alt="" loading="lazy" onError={e => { e.target.style.visibility = 'hidden'; }} />
      {t.w > 74 && t.h > 62 && <span>{size(t.it.size)}</span>}{t.w > 34 && t.h > 34 && <u><Icon n="check" s={14} /></u>}</button>
    {room && <button className="tile-look" data-video={video || undefined} aria-label={`${video ? 'Play' : 'View'} ${t.it.name}`} title={video ? 'Play video' : 'View photo'} onClick={() => look(t.it)}><Icon n={video ? 'play' : 'eye'} s={video ? 20 : 18} fill={video} /></button>}</div>; })}</div>;
}
function FileList({ items, off, toggle, look, device, live }) {
  const [n, setN] = useState(100);
  return <div className="filelist" onScroll={e => { const t = e.currentTarget; if (t.scrollHeight - t.scrollTop - t.clientHeight < 600 && n < items.length) setN(n + 100); }}>{items.slice(0, n).map(i => <div className="filerow" key={i.id}>
    <input type="checkbox" aria-label={`Delete ${i.name}`} disabled={!live} checked={!off.has(i.id)} onChange={() => toggle(i.id)} /><button className="row-look" aria-label={`${i.kind === 'video' ? 'Play' : 'View'} ${i.name}`} onClick={() => look(i)}><img src={`vault://phone/${encodeURIComponent(device)}/${i.id}`} alt="" loading="lazy" onError={e => { e.target.style.visibility = 'hidden'; }} />{i.kind === 'video' && <Icon n="play" s={16} fill />}</button>
    <span className="fname">{i.name}<small>{i.folder}</small></span><span>{shortDay(i.at)}</span><span className={'state ' + i.state}>{i.state === 'safe' ? 'Backed up' : 'Not backed up yet'}</span><b>{size(i.size)}</b></div>)}</div>;
}

const MIN = [10, 25, 50, 100, 250, 500, 1000];
export function Clean({ app }) {
  const p = app.p, { items, device } = p;
  const [chose, setMode] = useState(null), [min, setMin] = useState(50), [recent, setRecent] = useState(2), [older, setOlder] = useState(6), [kind, setKind] = useState('all');
  const [off, setOff] = useState(new Set()), [view, setView] = useState('map'), [ask, setAsk] = useState(false), [look, setLook] = useState(null);
  // What each choice would free, so the numbers do the comparing.
  const frees = useMemo(() => { const a = monthsAgo(recent), b = monthsAgo(older), o = { large: 0, recent: 0, older: 0, all: 0 }; for (const i of items || []) { if (kind !== 'all' && i.kind !== kind) continue; const d = i.at.slice(0, 10); o.all += i.size; if (i.size >= min * 1e6) o.large += i.size; if (d >= a) o.recent += i.size; if (d < b) o.older += i.size; } return o; }, [items, min, recent, older, kind]);
  // Until the person chooses, start where there is something to gain.
  const mode = chose || ['large', 'older', 'recent'].find(v => frees[v]) || 'large';
  const picked = useMemo(() => {
    if (!items) return [];
    const from = monthsAgo(recent), to = monthsAgo(older);
    return items.filter(i => (kind === 'all' || i.kind === kind) && (mode === 'large' ? i.size >= min * 1e6 : mode === 'recent' ? i.at.slice(0, 10) >= from : mode === 'older' ? i.at.slice(0, 10) < to : true)).sort((a, b) => b.size - a.size);
  }, [items, mode, min, recent, older, kind]);
  useEffect(() => setOff(new Set()), [mode, min, recent, older, kind, device?.key]);
  if (!device) return <ConnectGuide app={app} />;
  const toggle = id => setOff(o => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const chosen = picked.filter(i => !off.has(i.id)), bytes = chosen.reduce((s, i) => s + i.size, 0), fresh = chosen.filter(i => i.state !== 'safe'), freshBytes = fresh.reduce((s, i) => s + i.size, 0);
  const rest = picked.slice(48), total = (items || []).reduce((s, i) => s + i.size, 0);
  const go = () => { setAsk(false); app.startClean({ key: device.key, list: chosen.map(i => i.id), fresh: fresh.map(i => i.id) }).then(() => setOff(new Set())); };
  if (p.scanning && !items) return <Scanning app={app} />;
  return <section className="screen clean">
    <PhoneBar p={p} app={app}>{items && !p.error && <p className="bar-note">{files(items.length)}, {size(total)} on this phone</p>}</PhoneBar>
    {p.error ? <ScanError p={p} /> : items && <>
      <div className="choices" role="radiogroup" aria-label="What to delete">
        {[['large', 'Large files', <>Bigger than <select value={min} onChange={e => { setMin(+e.target.value); setMode('large'); }} aria-label="Minimum size">{MIN.map(m => <option key={m} value={m}>{m >= 1000 ? '1 GB' : `${m} MB`}</option>)}</select></>],
          ['recent', 'Recent', <>From the last <select value={recent} onChange={e => { setRecent(+e.target.value); setMode('recent'); }} aria-label="Months back">{[1, 2, 3, 6, 12].map(m => <option key={m} value={m}>{m === 1 ? '1 month' : `${m} months`}</option>)}</select></>],
          ['older', 'Old', <>Older than <select value={older} onChange={e => { setOlder(+e.target.value); setMode('older'); }} aria-label="Older than">{[1, 2, 3, 6, 12, 24].map(m => <option key={m} value={m}>{m === 1 ? '1 month' : m === 24 ? '2 years' : m === 12 ? '1 year' : `${m} months`}</option>)}</select></>],
          ['all', 'Everything', <>Every photo and video</>]].map(([v, t, d]) => <div key={v} className="choice" data-on={mode === v || undefined}><button role="radio" aria-checked={mode === v} onClick={() => setMode(v)}>{t}</button><div>{d}</div><strong>{size(frees[v])}</strong></div>)}
      </div>
      <div className="clean-tools"><Segments label="File type" value={kind} onChange={setKind} options={[['all', 'Photos and videos'], ['video', 'Videos'], ['photo', 'Photos']]} /><p>{view === 'map' && picked.length > 0 && 'Bigger tiles are bigger files. Click a tile to keep it, or press play to watch it first.'}</p><Segments label="View" value={view} onChange={setView} options={[['map', 'Map'], ['list', 'List']]} /></div>
      {picked.length === 0 ? <div className="empty"><h2>Nothing matches</h2><p>{mode === 'large' ? `No files bigger than ${min >= 1000 ? '1 GB' : min + ' MB'}. Try a smaller size.` : 'Try a different time range or file type.'}</p></div>
        : view === 'map' ? <SizeMap items={picked} off={off} toggle={toggle} look={setLook} device={device.key} live={!app.job} /> : <FileList items={picked} off={off} toggle={toggle} look={setLook} device={device.key} live={!app.job} />}
      {picked.length > 0 && <footer className="actionbar"><div className="freed"><strong><Count to={bytes} show={size} /></strong><span>{files(chosen.length)} selected{view === 'map' && rest.length ? `, including ${num(rest.length)} smaller ones not drawn` : ''}</span></div>
        <p>{fresh.length ? `${files(fresh.length)} will be copied to this laptop first.` : chosen.length ? 'All of these are already safe on this laptop.' : 'Everything is set to stay.'}</p>
        <button className="btn danger big" disabled={!chosen.length || !!app.job} onClick={() => setAsk(true)}><Icon n="trash" />{fresh.length ? 'Back up and delete' : 'Delete from phone'}</button></footer>}
    </>}
    {ask && <ConfirmDelete {...{ app, onChanged: p.refresh, device, chosen, bytes, fresh, freshBytes, everything: mode === 'all' }} onNo={() => setAsk(false)} onYes={go} />}
    {look && <PhonePreview {...{ app, item: look, device: device.key, kept: off.has(look.id), onToggle: app.job ? null : () => toggle(look.id), onClose: () => setLook(null) }} />}
  </section>;
}
function ConfirmDelete({ app, onChanged, device, chosen, bytes, fresh, freshBytes, everything, onNo, onYes }) {
  const [typed, setTyped] = useState('');
  return <Dialog title={`Delete ${files(chosen.length)} from ${device.name}?`} onClose={onNo}>
    <p>This frees {size(bytes)} on the phone. {device.folder ? 'The files go to the Windows Recycle Bin if that drive has one.' : 'It cannot be undone on the phone.'}{device.wifi ? ' The phone will ask you to allow it.' : ''}</p>
    <ul className="plain">{fresh.length > 0 && <li>First, {files(fresh.length)} ({size(freshBytes)}) will be copied to this laptop.</li>}<li>Every laptop copy has been read in full and compared. If one changed since, or was not read lately, it is read again now. Anything that fails stays on the phone.</li><li>Afterwards this laptop may hold your only copy.</li>
      {device.os === 'ios' && <li>If iCloud Photos is on, the iPhone may block deleting from a computer. If it allows it, the photos also leave iCloud.</li>}</ul>
    {fresh.length > 0 && <><p className="saveto-label">Save the copies on this laptop in</p><SaveTo app={app} need={freshBytes} onChanged={onChanged} /></>}
    {everything && <label className="field">Type DELETE to confirm<input autoFocus value={typed} onChange={e => setTyped(e.target.value)} /></label>}
    <div className="dialog-actions"><button className="btn" autoFocus={!everything} onClick={onNo}>Keep them</button><button className="btn danger" disabled={(everything && typed.trim().toUpperCase() !== 'DELETE') || (fresh.length > 0 && freshBytes > app.free)} onClick={onYes}>{fresh.length ? 'Back up and delete' : 'Delete from phone'}</button></div>
  </Dialog>;
}
const took = ms => { const s = Math.max(1, Math.round(ms / 1000)); return s < 90 ? `${s} ${s === 1 ? 'second' : 'seconds'}` : `${Math.round(s / 60)} minutes`; };
export function Report({ r, onClose }) {
  const stopped = r.stopped || (r.status !== 'done' && r.status);
  return <Dialog title={r.deleted ? <><Count to={r.bytes} show={size} /> freed{r.ms && r.ms < 36e5 ? ` in ${took(r.ms)}` : ''}</> : stopped ? 'Stopped before deleting anything' : 'Nothing was deleted'} onClose={onClose}>
    <p>{r.deleted ? `${files(r.deleted)} deleted from the phone. Your copies are in the library.` : 'Your phone is unchanged.'}{r.error ? ` ${r.error === 'DEVICE_GONE' ? 'The phone was disconnected. Connect it again to continue.' : r.error}` : ''}</p>
    {r.kept?.length > 0 && <details open={r.kept.length < 6}><summary>{files(r.kept.length)} stayed on the phone</summary><ul className="kept">{r.kept.slice(0, 200).map(k => <li key={k.id}><span>{k.name}</span><small>{k.reason}</small></li>)}</ul></details>}
    <div className="dialog-actions"><button className="btn primary" autoFocus onClick={onClose}>Done</button></div>
  </Dialog>;
}
