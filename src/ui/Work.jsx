import { name as NAME } from '../name.json';
import { useEffect, useRef, useState } from 'react';
import { call, Dialog, Icon, MONTHS, Progress, eta, files, num, parts, size, thumb, useEvent } from './lib.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Every line is true for the photo it sits under; nothing is guessed about what is in the picture.
function memoryLine(at, kind, n) {
  const [y, m, d] = parts(at), now = new Date(), ago = now.getFullYear() - y, years = ago === 1 ? 'a year' : `${ago} years`, day = DAYS[new Date(y, m - 1, d).getDay()], it = kind === 'video' ? 'video' : 'day';
  if (ago > 0 && m === now.getMonth() + 1 && d === now.getDate()) return `On this day, ${years} ago`;
  if (ago > 0 && m === now.getMonth() + 1) return `This month, ${years} ago`;
  if (ago > 0) return [`Do you remember this ${it}?`, `It has been about ${years}`, `A ${day} in ${MONTHS[m - 1]}`, 'You kept this one', `Back in ${y}`][n % 5];
  return ['Still fresh, this one', `A ${day} in ${MONTHS[m - 1]}`, 'From this year'][n % 3];
}

// Photos worth showing while someone waits. Held outside React: hundreds may arrive each minute.
export function useMoments(phoneKey) {
  const pool = useRef([]), seen = useRef(new Set()), [strip, setStrip] = useState([]), last = useRef(0);
  useEvent(m => {
    let it = null;
    if (m.type === 'scan' && m.data.pick) it = { src: `vault://phone/${encodeURIComponent(m.data.device)}/${m.data.pick.id}`, ...m.data.pick };
    if (m.type === 'thumb' && m.data.ok && m.data.at) { it = { src: thumb(m.data.id), id: m.data.id, at: m.data.at, kind: m.data.kind }; if (Date.now() - last.current > 1200) { last.current = Date.now(); setStrip(s => [it, ...s].slice(0, 9)); } }
    if (!it || seen.current.has(it.src) || pool.current.some(x => x.src === it.src)) return;
    pool.current.push(it); if (pool.current.length > 40) pool.current.splice(Math.floor(Math.random() * 30), 1);
  });
  useEffect(() => { pool.current = []; }, [phoneKey]);
  const next = useRef(() => { const p = pool.current; if (!p.length) return null; const y = new Date().getFullYear(); let b = 0, best = -1; p.forEach((x, i) => { const s = Math.min(8, y - x.at.slice(0, 4)) + Math.random() * 6; if (s > best) { best = s; b = i; } }); const it = p.splice(b, 1)[0]; seen.current.add(it.src); return it; }).current;
  return { next, strip };
}
// Shows one photo at a time. Each develops from blueprint blue into full colour, like a cyanotype print.
function Developing({ moments, small }) {
  const [now, setNow] = useState(null), n = useRef(0);
  useEffect(() => {
    let on = true, t; const step = () => {
      const it = moments.next(); if (!it) { t = setTimeout(step, 700); return; }
      const img = new Image(); img.onload = () => { if (!on) return; n.current++; setNow({ ...it, k: n.current, r: img.naturalWidth / img.naturalHeight }); t = setTimeout(step, small ? 5000 : 5600); }; img.onerror = () => { if (on) t = setTimeout(step, 150); }; img.src = it.src;
    }; step(); return () => { on = false; clearTimeout(t); };
  }, []);
  if (small) return <span className="dock-photo">{now && <img key={now.k} src={now.src} alt="" />}</span>;
  if (!now) return <div className="print blank"><div className="print-wait"><i /><i /><i /></div><p>Your photos will appear here in a moment</p></div>;
  const [y, m, d] = parts(now.at);
  return <figure className="print" key={now.k}><div className="print-photo" style={{ '--r': Math.min(1.7, Math.max(.7, now.r)) }}><img src={now.src} alt="" /><i /></div><figcaption><b>{memoryLine(now.at, now.kind, now.k)}</b><span>{d} {MONTHS[m - 1]} {y}</span></figcaption></figure>;
}
function Years({ years }) {
  const list = Object.entries(years).filter(([y]) => +y > 1990).slice(-12); if (list.length < 2) return null; const top = Math.max(...list.map(x => x[1]));
  return <div className="years" role="img" aria-label={'Files found by year: ' + list.map(([y, n]) => `${y}: ${n}`).join(', ')}>{list.map(([y, n]) => <span key={y} title={`${y}: ${num(n)}`}><i style={{ transform: `scaleY(${Math.max(.03, n / top)})` }} /><small>{y.slice(2)}</small></span>)}</div>;
}
function Elapsed({ since }) { const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []); const s = Math.floor((Date.now() - since) / 1000); return <>{s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`}</>; }

// What to say about the current job, shared by the full view and the minimised bar.
export function describe(work, scanning) {
  if (!work) {
    const s = scanning || {}, share = s.expect && s.count ? Math.min(.98, s.count / s.expect) : null;
    return { title: 'Scanning your phone', big: num(s.count || 0), unit: 'photos and videos found', value: share, left: share ? `${Math.round(share * 100)}% of last time's count` : '', stats: [['Size so far', size(s.bytes || 0)], ['Looking in', s.folder || 'Opening the phone'], ['Time', <Elapsed since={s.since || Date.now()} />]], line: `${num(s.count || 0)} found${s.bytes ? `, ${size(s.bytes)}` : ''}` };
  }
  const p = work.p;
  if (work.look && !p) return { title: 'Looking for new photos', big: num(work.look.count || 0), unit: 'photos and videos checked', value: null, left: '', stats: [['Looking in', work.look.folder || 'Opening the phone']], line: `${num(work.look.count || 0)} checked` };
  if (work.phase === 'clean' && p?.asking) return { title: 'Answer on your phone', big: num(p.asking), unit: 'files checked and ready to delete', value: null, left: 'Tap Allow on the phone to delete them', stats: [['Freed so far', size(p.bytes)], ['If nothing shows', `Open the notification from ${NAME}`]], line: 'Tap Allow on the phone' };
  if (work.phase === 'clean') return { title: 'Checking copies and deleting', big: p ? size(p.bytes) : '0 KB', unit: 'freed on your phone', value: p ? p.done / (p.total || 1) : 0, left: p ? `${num(p.done)} of ${num(p.total)} done` : 'Getting ready', stats: [['Now', p?.name || 'Getting ready'], ['Checked', p ? `${num(p.done)} of ${num(p.total)}` : '0']], line: p ? `${num(p.done)} of ${num(p.total)}, ${size(p.bytes)} freed` : 'Getting ready' };
  const big = p?.first && p.first.files < p.first.total && p.first.total < p.totalFiles ? p.first : null, left = !p ? 'Getting ready' : p.counting ? 'Still scanning, so time left will show soon' : eta(p.eta);
  return { title: work.kind === 'clean' ? 'Copying to this laptop first' : big ? 'Copying the big files first' : 'Copying to this laptop', big: p ? num(p.files) : '0', unit: p ? `of ${num(p.totalFiles)}${p.counting ? ' found so far' : ''} copied` : 'files copied', value: p ? p.bytes / (p.total || 1) : 0, left,
    stats: [...(big ? [['Big files', `${num(big.files)} of ${num(big.total)}, then ${num(p.totalFiles - p.first.total)} smaller ones`]] : []), ['Copied', p ? `${size(p.bytes)} of ${size(p.total)}` : '0 KB'], ['Speed', p?.speed ? `${size(p.speed)} per second` : 'Measuring'], ['Now', p?.name || 'Getting ready']], line: p ? `${num(p.files)} of ${num(p.totalFiles)}, ${size(p.bytes)} of ${size(p.total)}${p.speed ? `, ${size(p.speed)}/s` : ''}` : 'Getting ready' };
}
function Bar({ value }) { return value == null ? <div className="sweep" /> : <Progress value={value} />; }

export function Stage({ app, work, scanning, onMinimise, children }) {
  const d = describe(work, scanning), hide = app.prefs.reveal === 'off';
  return <section className="stage-view" aria-label={d.title}><header><h1>{d.title}</h1><button className="btn ghost" onClick={() => app.setPrefs({ reveal: hide ? 'on' : 'off' })}>{hide ? 'Show photos' : 'Hide photos'}</button>{onMinimise && <button className="btn ghost" onClick={onMinimise}><Icon n="minimise" s={18} />Minimise</button>}</header>
    <div className="stage-body" data-plain={hide || undefined}>{!hide && <Developing moments={app.moments} />}
      <div className="stage-info"><p className="stage-big"><strong>{d.big}</strong><span>{d.unit}</span></p><Bar value={d.value} />{d.left && <p className="stage-left" role="status">{d.left}</p>}
        <dl>{d.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{!work && scanning?.years && <Years years={scanning.years} />}
        {work && !hide && work.phase === 'import' && app.moments.strip.length > 0 && <div className="strip" aria-hidden="true">{app.moments.strip.map(s => <img key={s.src} src={s.src} alt="" />)}</div>}
        <div className="stage-actions">{children}{work && <button className="btn ghost" onClick={() => call('stop')}>{work.phase === 'import' && work.kind === 'backup' ? <><Icon n="pause" s={18} />Pause</> : 'Stop'}</button>}</div>
        <p className="stage-note">{work?.folder ? 'Minimise this and use the rest of the app. The photos in the folder stay where they are.' : work ? 'Minimise this and use the rest of the app. Keep the phone connected and unlocked.' : 'Open any other screen if you like. The scan keeps going while the phone is connected.'}</p></div></div></section>;
}
export function Dock({ app, work, scanning, onOpen }) {
  const d = describe(work, scanning), hide = app.prefs.reveal === 'off';
  return <aside className="dock" aria-label={d.title}><Bar value={d.value} />{!hide && <Developing moments={app.moments} small />}<button className="dock-main" onClick={onOpen}><b>{d.title}</b><span>{d.line}</span></button>
    {d.value != null && <strong className="dock-part">{Math.floor(d.value * 100)}%</strong>}<p className="dock-left" role="status">{work ? work.phase === 'import' && work.p?.counting ? 'Still scanning' : d.left : d.left || <Elapsed since={scanning.since} />}</p><button className="btn ghost" onClick={() => call('stop', work ? 'work' : 'scan')}>{work?.kind === 'backup' ? 'Pause' : 'Stop'}</button><button className="btn ghost" onClick={onOpen}><Icon n="expand" s={18} />Open</button></aside>;
}

// Play a video or see a photo that is still on the phone, before deciding about it.
export function PhonePreview({ device, item, kept, onToggle, onClose, app }) {
  const [url, setUrl] = useState(null), [err, setErr] = useState(null), [got, setGot] = useState(0), [bad, setBad] = useState(false), video = item.kind === 'video';
  useEffect(() => { let on = true; call('preview', device, item.id).then(r => on && setUrl(r.url), e => on && setErr(e.message)); return () => { on = false; call('cancelPreview'); }; }, [item.id]);
  useEvent(m => { if (m.type === 'preview' && m.data.id === item.id) setGot(m.data.bytes); });
  const outside = () => call(item.mediaId && url?.includes('/view/') ? 'reveal' : 'openPreview', item.mediaId).catch(e => app.toast(e.message));
  return <Dialog title={item.name} onClose={onClose} wide><div className="look">
    {err ? <div className="look-msg"><p>{err}</p></div> : bad ? <div className="look-msg"><p>This {video ? 'video' : 'photo'} uses a format {NAME} can't show here.</p><button className="btn" onClick={outside}>Open it in Windows</button></div>
      : url ? video ? <video src={url} controls autoPlay onError={() => setBad(true)} /> : <img src={url} alt={item.name} onError={() => setBad(true)} />
        : <><img className="look-wait" src={`vault://phone/${encodeURIComponent(device)}/${item.id}`} alt="" onError={e => { e.target.style.visibility = 'hidden'; }} /><div className="look-msg"><p>Bringing it over from the phone</p><Progress value={got / (item.size || 1)} /><p>{size(got)} of {size(item.size)}</p></div></>}</div>
    <div className="dialog-actions"><p className="look-meta">{size(item.size)}{item.state === 'safe' ? ', backed up on this laptop' : ', not backed up yet'}</p>{onToggle && <button className="btn" onClick={onToggle}>{kept ? 'Select for deletion' : 'Keep on phone'}</button>}<button className="btn primary" autoFocus onClick={onClose}>Close</button></div></Dialog>;
}
