import { useEffect, useMemo, useRef, useState } from 'react';
import { SaveTo, ScanError, Scanning } from './Phone.jsx';
import { Reels } from './Living.jsx';
import { A } from './Gallery.jsx';
import { describe } from './Work.jsx';
import { name as NAME } from '../name.json';
import { draw, newCode } from './qr.js';
import { DAYS, Dialog, Icon, MONTHS, Progress, call, daysAgo, explain, files, hour, num, size, thumb, useEvent, when } from './lib.jsx';

export const COLORS = ['#4FC9A4', '#F08A72', '#B79BF0', '#F08FB6', '#A9C267'];
export const Face = ({ p, s = 40 }) => <span className="face" style={{ background: p?.color || COLORS[((p?.id || 1) - 1) % COLORS.length], width: s, height: s, fontSize: s * .45 }} aria-hidden="true">{(p?.name || '?').trim()[0]?.toUpperCase()}</span>;
const at = t => { const [h, m] = t.split(':'); return hour(new Date(2000, 0, 1, h, m)); };
export function planText(plan, wifi = true) {
  if (!plan || plan.mode === 'off') return 'Only when you press Back up now';
  const t = plan.mode === 'new' ? wifi ? 'By itself, when there are new photos' : 'By itself, when it is plugged in' : plan.mode === 'hours' ? plan.hours === 1 ? 'Every hour' : `Every ${plan.hours} hours` : plan.mode === 'daily' ? `Every day around ${at(plan.time)}` : `Every ${DAYS[plan.day]} around ${at(plan.time)}`;
  return plan.charging && wifi ? `${t}, while charging` : t;
}
// What to say about one phone. Being away is normal; only days without a backup deserve attention.
function status(p) {
  if (p.running) return { t: 'Backing up now', tone: 'busy' };
  if (p.problem) return { t: p.problem, tone: 'warn' };
  if (p.here && !p.ready) return { t: p.os === 'ios' ? 'Unlock the iPhone and tap Trust' : 'Locked. Unlock it to continue', tone: 'warn' };
  if (!p.last) return { t: p.error ? `Stopped. ${explain(p.error).split('. ')[0].replace(/\.?$/, '.')}` : p.ready ? 'Not backed up yet' : 'Not backed up yet, and away now', tone: p.error ? 'warn' : '' };
  const old = daysAgo(p.last) >= (p.plan?.mode === 'weekly' ? 9 : 3), away = p.ready ? '' : 'Away now. ';
  if (old && p.plan && p.plan.mode !== 'off') return { t: `Not backed up since ${when(p.last).replace(/^on /, '')}`, tone: 'warn', help: true };
  if (p.only === 'big' && p.waiting) return { t: `Big files copied. ${num(p.waiting)} smaller ones left for later`, tone: 'wait' };
  if (p.error && p.tried > p.last) return { t: `Last try stopped. ${explain(p.error).split('. ')[0].replace(/\.?$/, '.')}`, tone: 'warn' };
  if (p.waiting) return { t: `${away}${files(p.waiting)} waiting`, tone: 'wait' };
  if (p.hold === 'charger') return { t: 'Waits until the phone is charging', tone: 'wait' };
  return { t: `${away}${p.ready ? 'Backed up' : 'Last backup'} ${when(p.last)}`, tone: p.ready ? 'safe' : '' };
}

export function PlanEditor({ plan, onChange, wifi, name }) {
  const p = { mode: 'off', hours: 6, time: '21:00', day: 0, charging: false, ...plan }, set = x => onChange({ ...p, ...x });
  const row = (mode, body) => <label className="plan-row" data-on={p.mode === mode || undefined}><input type="radio" name={name} checked={p.mode === mode} onChange={() => set({ mode })} /><span>{body}</span></label>;
  const time = mode => <input type="time" aria-label="Time" value={p.time} onChange={e => e.target.value && set({ mode, time: e.target.value })} />;
  if (!wifi) return <div className="plan">{row('new', 'Each time I plug it in')}{row('off', 'Only when I press Back up now')}</div>;
  return <div className="plan">
    {row('new', <>When there are new photos <em>Recommended</em></>)}
    {row('hours', <>Every <select aria-label="Hours between backups" value={p.hours} onChange={e => set({ mode: 'hours', hours: +e.target.value })}>{[1, 3, 6, 12].map(h => <option key={h} value={h}>{h === 1 ? '1 hour' : `${h} hours`}</option>)}</select></>)}
    {row('daily', <>Every day around {time('daily')}</>)}
    {row('weekly', <>Every <select aria-label="Day" value={p.day} onChange={e => set({ mode: 'weekly', day: +e.target.value })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select> around {time('weekly')}</>)}
    {row('off', 'Only when I press Back up now')}
    <label className="toggle"><input type="checkbox" disabled={p.mode === 'off'} checked={p.charging} onChange={e => set({ charging: e.target.checked })} />Only while the phone is charging</label>
    <p className="hint">Works when the phone and laptop are on the same Wi-Fi. If one is away, the backup runs when both are back.</p></div>;
}
// Choose a person who already lives in this library, or add one.
function Owner({ people, value, onChange }) {
  const fresh = value.id === null;
  return <div className="owner"><div className="chips" role="radiogroup" aria-label="Whose phone is this?">{people.map(p => <button type="button" key={p.id} role="radio" aria-checked={value.id === p.id} onClick={() => onChange({ id: p.id, name: p.name === 'Me' ? '' : p.name })}><Face p={p} s={26} />{p.name}</button>)}<button type="button" role="radio" aria-checked={fresh} onClick={() => onChange({ id: null, name: '' })}><Icon n="plus" s={18} />Someone else</button></div>
    {(fresh || people.find(p => p.id === value.id)?.name === 'Me') && <label className="field">{fresh ? 'Their name' : 'Your name'}<input value={value.name} maxLength="40" autoFocus={fresh} placeholder={fresh ? '' : 'Me'} onChange={e => onChange({ ...value, name: e.target.value })} /></label>}</div>;
}

// Asked once for each new phone: whose it is, how often, and where copies go.
export function Setup({ app, phoneKey, onClose }) {
  const p = app.phones.find(x => x.key === phoneKey) || app.devices.find(d => d.key === phoneKey) || {}, wifi = phoneKey.startsWith('wifi:'), folder = phoneKey.startsWith('folder:') && !app.phones.some(x => x.key === phoneKey); // a phone that was paired a moment ago may not be listed yet
  const [who, setWho] = useState({ id: app.people.length === 1 || !p.person ? app.people[0]?.id ?? 1 : p.person, name: '' }), [plan, setPlan] = useState({ mode: 'new' }), [share, setShare] = useState(null), [stay, setStay] = useState(true), [big, setBig] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const askStay = app.prefs.background === undefined && !folder && plan.mode !== 'off', person = app.people.find(x => x.id === who.id), askShare = !wifi && !folder && (who.id === null || person?.shared === null);
  const go = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      let id = who.id; if (id === null) id = await call('savePerson', { name: who.name, color: COLORS[app.people.length % COLORS.length] }); else if (who.name.trim() && person?.name === 'Me') await call('savePerson', { id, name: who.name });
      if (askShare) await call('share', id, share); if (!folder && p.person !== id) await call('setOwner', phoneKey, id);
      if (!folder && big) await call('setOnly', phoneKey, true); if (askStay) await app.setPrefs({ background: stay ? 'on' : 'off' }); await app.refreshPeople();
      onClose(); app.begin(phoneKey); if (!folder) await call('setPlan', phoneKey, plan);
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  return <Dialog title={`Set up ${p.name || 'this phone'}`} onClose={onClose}><form onSubmit={go} className="setup">
    {!folder && <><h3>Whose phone is this?</h3><Owner people={app.people} value={who} onChange={setWho} />
      {who.id === null && wifi && <p className="hint">Their photos stay under their own name until they choose, on their phone, to show them with everyone's.</p>}
      {askShare && <fieldset className="share"><legend>Show these photos together with everyone's?</legend><label><input type="radio" name="share" checked={share === true} onChange={() => setShare(true)} />Yes, together</label><label><input type="radio" name="share" checked={share === false} onChange={() => setShare(false)} />No, only under their name</label><p className="hint">Either way, anyone who uses this laptop can open them.</p></fieldset>}
      <h3>When should it back up?</h3><PlanEditor plan={plan} onChange={setPlan} wifi={wifi} name="setup-plan" />
      <h3>What should it copy?</h3><div className="plan"><label className="plan-row" data-on={!big || undefined}><input type="radio" name="what" checked={!big} onChange={() => setBig(false)} /><span>Everything, big files first</span></label><label className="plan-row" data-on={big || undefined}><input type="radio" name="what" checked={big} onChange={() => setBig(true)} /><span>Only big files for now<small>Videos over 50 MB and photos over 8 MB</small></span></label></div>
      {askStay && <label className="toggle stay"><input type="checkbox" checked={stay} onChange={e => setStay(e.target.checked)} /><span>Keep backing up when this window is closed<small>{NAME} stays next to the clock and starts with Windows. You can change this in Settings.</small></span></label>}</>}
    <h3>Where should copies go?</h3><SaveTo app={app} need={0} onChanged={async () => {}} />{err && <p className="warn" role="alert">{err}</p>}
    <div className="dialog-actions pinned"><button type="button" className="btn" onClick={onClose}>Not now</button><button className="btn primary" data-focus disabled={busy || (who.id === null && !who.name.trim()) || (askShare && share === null)}>Start backing up</button></div></form></Dialog>;
}

// The phone scans the code and downloads its app from this laptop.
function GetApp() {
  const [on, setOn] = useState(false), [g, setG] = useState(null), [step, setStep] = useState(''), [err, setErr] = useState(''), [slow, setSlow] = useState(false);
  useEffect(() => { if (!on) return; let gone = false; setErr(''); setStep(''); setSlow(false); call('giveApp', true).then(x => { if (!gone) setG(x); }, e => { if (!gone) setErr(e.message); }); const t = setTimeout(() => setSlow(true), 40000), off = window.vault.on(m => { if (m.type === 'give') setStep(s => s === 'sent' ? s : m.data.step); }); return () => { gone = true; clearTimeout(t); off(); setG(null); call('giveApp', false).catch(() => {}); }; }, [on]);
  const file = () => call('phoneApp').catch(e => setErr(e.message));
  if (!on) return <div className="getapp"><span><b>The app is not on the phone yet?</b><small>Scan a code with the phone and download it from this laptop.</small></span><button type="button" className="btn" onClick={() => setOn(true)}>Get the phone app</button></div>;
  return <div className="getapp scan">{g && <svg className="qr" viewBox="-3 -3 35 35" role="img" aria-label={`Code for ${g.url}`} shapeRendering="crispEdges"><path fill="#000" d={g.code.map((r, y) => [...r].map((c, x) => c === '1' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')} /></svg>}
    <span><b>{step === 'sent' ? 'The phone has the app' : step === 'part' ? 'Sending the app to the phone' : step === 'open' ? 'The phone is here. Tap Download on it.' : 'Point the phone\'s camera at this code'}</b>
      <small>{step === 'sent' ? 'Open the downloaded file on the phone and install it. Then type its code above.' : <>Or open this address in the phone's browser: <em>{g?.url.replace('http://', '')}</em>. The phone has to be on the same Wi-Fi. If Windows asks whether to allow {NAME}, choose <em>Allow</em>.</>}</small>
      {slow && !step && <small>Nothing opens on the phone? Check that it is on the same Wi-Fi and not on mobile data. Windows may also be blocking it: search Start for Allow an app through Windows Firewall, and tick both boxes next to {NAME}. Or skip this: connect the phone by cable, choose File transfer, and copy the file to its Download folder.</small>}{err && <small className="warn" role="alert">{err}</small>}
      <button type="button" className="textlink" onClick={file}>Show the file instead</button></span></div>;
}

// Photos that are already on this laptop: choose a folder, see what is new in it, copy.
// Three ways to show photos that came from a folder and not from a phone. Asked after an import, changed in Settings.
export const MixChoice = ({ app }) => <div className="plan">{[['dated', 'With my phone photos, if they have a date', 'The others wait in No date'], ['all', 'All together', 'Photos without a date go by the date of their file'], ['apart', 'On their own', 'In a tab called Imported, away from the globe and stories']].map(([k, t, d]) => <label key={k} className="plan-row" data-on={(app.prefs.mix || 'dated') === k || undefined}><input type="radio" name="mix" checked={(app.prefs.mix || 'dated') === k} onChange={() => app.setPrefs({ mix: k })} /><span>{t}<small>{d}</small></span></label>)}</div>;
const Code = ({ code }) => { const q = useMemo(() => draw(code), [code]); return <svg className="qr-code" viewBox="-3 -3 27 27" role="img" aria-label="Code to scan with the phone" shapeRendering="crispEdges"><rect x="-3" y="-3" width="27" height="27" fill="#fff" /><path fill="#000" d={q.flatMap((r, y) => r.map((v, x) => v ? `M${x} ${y}h1v1h-1z` : '')).join('')} /></svg>; };
export function AddPhone({ app, onClose, onReady }) {
  const [kind, setKind] = useState('wifi'), [secret] = useState(newCode), [typing, setTyping] = useState(false), [found, setFound] = useState(null), [code, setCode] = useState(''), [address, setAddress] = useState(''), [manual, setManual] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [since] = useState(Date.now()), box = useRef(), sent = useRef('');
  const plugged = app.devices.filter(d => !d.wifi && !d.folder), letters = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), shown = letters.length > 4 ? `${letters.slice(0, 4)} ${letters.slice(4)}` : letters;
  // Keeps looking by itself, so there is nothing to press once the phone app is open.
  useEffect(() => { if (kind !== 'wifi' || busy) return; let on = true, t; const look = async () => { const l = await call('wifiFind').catch(() => []); if (!on) return; setFound(l.filter(f => f.pairing)); if (!l.some(f => f.scanned)) tried.current.clear(); const s = l.find(f => f.scanned && !tried.current.has(f.address)); if (s) { tried.current.add(s.address); return meet(s.address, secret); } t = setTimeout(look, 4000); }; look(); return () => { on = false; clearTimeout(t); }; }, [kind, busy]);
  const tried = useRef(new Set()), meet = async (at, c) => { setBusy(true); setErr(''); try { const key = await call('wifiPair', at, c); app.setPhone(key); onReady(key); } catch (x) { setErr(x.message); if (/address/.test(x.message)) setManual(true); setBusy(false); box.current?.select(); } }, go = () => { sent.current = letters; return meet(address || (found?.length === 1 ? found[0].address : ''), letters); };
  useEffect(() => { if (letters.length === 8 && !busy && sent.current !== letters) go(); }, [letters]);
  useEffect(() => { if (!busy) box.current?.focus(); }, [busy, kind]);
  const folder = async () => { try { const k = await call('addFolder'); if (k) { app.setPhone(k); onClose(); } } catch (e) { setErr(e.message); } };
  const one = found?.length === 1 ? found[0] : null, slow = found && !found.length && Date.now() - since > 25000;
  return <Dialog title="Add a phone" onClose={onClose}>
    <div className="kinds" role="radiogroup" aria-label="How to connect">{[['wifi', 'wifi', 'Android', 'Over Wi-Fi'], ['cable', 'phone', 'Android', 'By cable'], ['ios', 'phone', 'iPhone', 'By cable'], ['folder', 'folder', 'Folder', 'Or memory card'], ['snap', 'chat', 'Snapchat', 'Memories']].map(([k, i, t, d]) => <button key={k} role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setErr(''); }}><Icon n={i} s={22} /><b>{t}</b><small>{d}</small></button>)}</div>
    {kind === 'wifi' && <form onSubmit={e => { e.preventDefault(); if (letters.length === 8) go(); }}>
      <p className="seek" data-found={(typing && !!one) || undefined} role="status">{typing && one ? <Icon n="check" s={18} /> : <i />}{busy ? 'Connecting' : !typing ? 'Waiting for your phone to scan this' : one ? `Found ${one.name || 'your phone'}. Type the code it shows.` : found?.length > 1 ? 'More than one phone is waiting. Type the address of yours below.' : `Open ${NAME} on the phone. Looking for it on this Wi-Fi.`}</p>
      {!typing ? <div className="qr"><Code code={secret} /><ol className="steps"><li>Open {NAME} on the phone.</li><li>Choose <b>Connect my laptop</b>, then <b>Scan the laptop</b>.</li><li>Point the camera at this square.</li></ol></div> : <input className="code" aria-label="Code from the phone" placeholder="ABCD 2345" ref={box} autoComplete="off" spellCheck="false" value={shown} disabled={busy} onChange={e => setCode(e.target.value)} />}
      <button type="button" className="textlink" onClick={() => { setTyping(!typing); setErr(''); }}>{typing ? 'Scan with the phone instead' : 'Type a code instead'}</button>
      {slow && <ul className="plain"><li>Are both on the same Wi-Fi? A guest network often keeps devices apart.</li><li>Is the phone app open and showing a code?</li></ul>}
      {typing && (manual || found?.length > 1 ? <label className="field">Address shown on the phone<input value={address} placeholder="192.168.1.20" onChange={e => setAddress(e.target.value)} /></label> : <button type="button" className="textlink" onClick={() => setManual(true)}>Type the phone's address instead</button>)}
      {err && <p className="warn" role="alert">{err}</p>}
      <GetApp /></form>}
    {(kind === 'cable' || kind === 'ios') && <><ol className="steps">{kind === 'cable' ? <><li>Connect the phone with its charging cable and unlock it.</li><li>Pull down the notifications, tap the USB one, and choose File transfer.</li></> : <><li>Install the free app Apple Devices from the Microsoft Store and open it once. Windows needs it to talk to an iPhone.</li><li>On the iPhone, open Settings, Apps, Photos. At the bottom, set Transfer to Mac or PC to Keep Originals.</li><li>Connect the iPhone with its cable, unlock it, tap Trust and type its passcode.</li><li>Keep the screen on until the first backup is done. Setting Auto-Lock to Never for that time helps.</li></>}</ol>
      {kind === 'ios' && <p className="hint">An iPhone needs no app of its own: after the first time, plugging it in is enough. Photos that are only in iCloud do not come over the cable. To include them, open Settings, your name, iCloud, Photos on the iPhone and choose Download and Keep Originals first.</p>}
      <p className="seek" data-found={plugged.some(d => d.ready) || undefined} role="status">{plugged.some(d => d.ready) ? <><Icon n="check" s={18} />{plugged.find(d => d.ready).name} is connected</> : <><i />{plugged.length ? `${plugged[0].name} is still locked` : 'Waiting for the cable'}</>}</p>
      <div className="dialog-actions"><button className="btn" onClick={onClose}>Close</button><button className="btn primary" disabled={!plugged.some(d => d.ready)} onClick={() => { app.setPhone(plugged.find(d => d.ready).key); onClose(); }}>Continue</button></div></>}
    {kind === 'snap' && <><p>Copy your Snapchat Memories to this laptop, with their dates and places.</p><div className="dialog-actions"><button className="btn primary" onClick={() => { onClose(); app.importSnaps(); }}>Show me how</button></div></>}
    {kind === 'folder' && <><p>Copy photos and videos from any folder on this laptop, a USB stick or an old backup. Afterwards you decide whether the originals stay.</p>{err && <p className="warn" role="alert">{err}</p>}<div className="dialog-actions"><button className="btn primary" onClick={() => { onClose(); app.importFolder(); }}>Choose a folder</button></div>
      <p className="hint card-hint">Emptying a memory card? <button type="button" className="textlink" onClick={folder}>Use the card like a phone</button>, and you can also free it up once everything is copied.</p></>}
  </Dialog>;
}

function Hero({ app, rows }) {
  const run = app.work?.kind === 'backup' ? app.work : null, scan = app.p.scanning, d = run ? describe(run) : null, named = p => p.name || 'your phone';
  const ready = rows.filter(p => p.ready), first = ready.find(p => !p.last), wait = ready.filter(p => p.waiting > 0), waiting = wait.reduce((n, p) => n + p.waiting, 0), late = rows.find(p => status(p).help), free = [...ready].sort((a, b) => (b.free || 0) - (a.free || 0))[0], known = rows.filter(p => p.last), last = Math.max(0, ...known.map(p => p.last));
  let h, sub, act = null; const folder = <button className="btn ghost big" onClick={app.importFolder}><Icon n="folder" s={19} />Import a folder</button>;
  if (run) { h = run.folder ? `Importing ${run.folder}` : run.key && rows.find(p => p.key === run.key)?.name ? `Backing up ${rows.find(p => p.key === run.key).name}` : d.title; sub = d.line; act = <><button className="btn ghost big" onClick={app.openWork}><Icon n="expand" s={18} />Watch it arrive</button><button className="btn ghost big" onClick={() => call('stop')}><Icon n="pause" s={18} />Pause</button></>; }
  else if (!rows.length && app.items.length) { h = 'Your photos are home'; sub = `${num(app.items.length)} photos and videos live on this laptop. Connect a phone to add more.`; act = <><button className="btn primary big" onClick={app.addPhone}><Icon n="plus" />Add a phone</button>{folder}</>; }
  else if (!rows.length) { h = 'Bring your photos home'; sub = 'Add a phone once. After that it can back itself up whenever it is on your Wi-Fi.'; act = <><button className="btn primary big" onClick={app.addPhone}><Icon n="plus" />Add a phone</button>{folder}</>; }
  else if (first) { h = `${first.name || 'Your phone'} is ready`; sub = 'Copy its photos and videos here. Nothing on the phone changes.'; act = <button className="btn primary big" disabled={!!app.job} onClick={() => app.backup(first.key)}><Icon n="backup" />Back up now</button>; }
  else if (waiting) { h = `${files(waiting)} to back up`; sub = wait.length === 1 ? `Waiting on ${named(wait[0])}.` : `Waiting on ${wait.length} phones.`; act = <button className="btn primary big" disabled={!!app.job} onClick={() => app.backup(wait[0].key)}><Icon n="backup" />Back up now</button>; }
  else if (late) { h = `${late.name || 'A phone'} needs a backup`; sub = `The last one was ${when(late.last)}.`; act = <button className="btn primary big" onClick={() => app.fix(late)}>See how to fix it</button>; }
  else if (!known.length) { h = 'Waiting for your phone'; sub = `Open ${NAME} on it, or plug it in and unlock it.`; }
  else { h = 'Everything is backed up'; sub = `${num(app.items.length)} photos and videos, last checked ${when(last)}.`; act = <>{free?.free > 1e6 && <button className="btn primary big" onClick={() => { app.setPhone(free.key); app.go('clean'); }}><Icon n="clean" />Free up {size(free.free)}</button>}</>; }
  const safe = !run && known.length > 0 && !first && !waiting && !late;
  return <header className="hero"><div className="hero-text"><h1>{safe && <svg className="done-tick" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" /><path d="M12 20.5l5.6 5.6L28.5 14.8" /></svg>}{h}</h1><p role="status">{sub}</p>{run && <div className="hero-progress">{d.value == null ? <div className="sweep" /> : <Progress value={d.value} />}{d.left && <p>{d.left}</p>}</div>}<div className="row">{act}{app.open.length > 11 && <button className="btn ghost big" onClick={app.explore}><Icon n="globe" s={20} />Enter the globe</button>}</div>{scan && !run && <p className="hero-scan">Looking through {app.devices.find(x => x.key === scan.key)?.name || 'the phone'}, {num(scan.count || 0)} found so far.</p>}</div></header>;
}

function Details({ app, p }) {
  const [folders, setFolders] = useState(null), [ask, setAsk] = useState(false), person = app.people.find(x => x.id === p.person), [who, setWho] = useState(null); const locked = !!app.job;
  useEffect(() => { if (p.folder) return; call('phoneFolders', p.key).then(setFolders).catch(() => setFolders([])); }, [p.key, p.last]);
  const run = async (f, m) => { try { await f(); if (m) app.toast(m); } catch (e) { app.toast(e.message); } }, skip = new Set(p.skip || []);
  const setSkip = n => run(async () => { const s = new Set(skip); s.has(n) ? s.delete(n) : s.add(n); await call('setSkip', p.key, [...s]); });
  const move = () => run(async () => { let id = who.id; if (id === null) id = await call('savePerson', { name: who.name, color: COLORS[app.people.length % COLORS.length] }); else if (who.name.trim() && app.people.find(x => x.id === id)?.name === 'Me') await call('savePerson', { id, name: who.name }); if (id !== p.person) await call('setOwner', p.key, id); setWho(null); await app.refreshPeople(); await app.reload(); });
  return <div className="phone-more"><section><h3>When to back up</h3><PlanEditor plan={p.plan} wifi={p.wifi} name={'plan' + p.key} onChange={x => run(() => call('setPlan', p.key, x))} /><label className="toggle"><input type="checkbox" checked={p.only === 'big'} disabled={locked} onChange={e => run(() => call('setOnly', p.key, e.target.checked))} /><span>Only big files for now<small>Videos over 50 MB and photos over 8 MB</small></span></label></section>
    <section><h3>Whose phone</h3>{who ? <><Owner people={app.people} value={who} onChange={setWho} /><p className="hint">Photos already copied from this phone move along.</p><div className="row"><button className="btn" onClick={() => setWho(null)}>Cancel</button><button className="btn primary" disabled={locked || (who.id === null && !who.name.trim())} onClick={move}>Save</button></div></> : <div className="row whose"><Face p={person} s={28} /><b>{person?.name}</b><button className="btn" disabled={locked} onClick={() => setWho({ id: p.person, name: '' })}>Change</button></div>}
      {person?.shared === null && (p.wifi ? <p className="hint">{person.name} has not chosen yet, on their phone, whether these photos join everyone's.</p> : <label className="toggle"><input type="checkbox" checked={false} onChange={() => run(async () => { await call('share', person.id, true); await app.refreshPeople(); })} />Show with everyone's photos</label>)}
      {folders?.length > 0 && <><h3>Folders to back up</h3><ul className="pick-folders">{folders.map(f => <li key={f.name}><label><input type="checkbox" checked={!skip.has(f.name)} disabled={locked} onChange={() => setSkip(f.name)} /><span title={f.name}>{f.name.split('\\').filter(Boolean).pop()}</span><small>{num(f.count)}, {size(f.bytes)}</small></label></li>)}</ul></>}
      {p.wifi && <button className="textlink remove" disabled={locked} onClick={() => setAsk(true)}>Disconnect this phone</button>}</section>
    {ask && <Dialog title={`Disconnect ${p.name}?`} onClose={() => setAsk(false)}><p>It stops backing up over Wi-Fi. Everything already copied stays in your library.</p><div className="dialog-actions"><button className="btn" autoFocus onClick={() => setAsk(false)}>Keep it</button><button className="btn danger" onClick={() => run(async () => { await call('wifiForget', p.key.slice(5)); setAsk(false); }, 'Phone disconnected')}>Disconnect</button></div></Dialog>}</div>;
}
export function Fix({ app, p, onClose }) {
  const [busy, setBusy] = useState(false), [no, setNo] = useState(false);
  const look = async () => { setBusy(true); setNo(false); const ok = p.ready || (p.wifi && await call('lookFor', p.key.slice(5)).catch(() => false)); setBusy(false); if (ok) { onClose(); app.toast(`${p.name} is here. Backing it up.`); setTimeout(() => app.backup(p.key), p.ready ? 0 : 2500); } else setNo(true); };
  return <Dialog title={`Reach ${p.name || 'the phone'} again`} onClose={onClose}>{p.wifi ? <ol className="steps"><li>Put the phone on the same Wi-Fi as this laptop.</li><li>Open {NAME} on the phone. It should say it is on.</li><li>If it stops again after a day or two, open Settings in the phone app and turn on Run with the screen off.</li></ol> : <ol className="steps"><li>Plug the phone in with its cable.</li><li>Unlock it, and choose File transfer or tap Trust.</li></ol>}{no && <p className="warn" role="alert">Still not reachable. Check the steps above and try again.</p>}
    <div className="dialog-actions"><button className="btn" onClick={onClose}>Close</button><button className="btn primary" disabled={busy} onClick={look}>{busy ? 'Looking' : 'Try again'}</button></div></Dialog>;
}
function Outcome({ r }) {
  return <div className="outcome" role="status">{r.status === 'done' ? <p>Copied {files(r.copied)}{r.duplicates ? ` and skipped ${num(r.duplicates)} identical ones` : ''}.{r.partialScan ? ' The scan did not finish, so scan again to check for more.' : ''}</p> : <p>{r.status === 'paused' ? 'Paused. Everything copied so far is saved.' : `Stopped. ${explain(r.error)}`}</p>}
    {r.tip === 'originals' && <p className="warn">The iPhone is converting photos while it sends them, so those copies cannot be checked. On the iPhone open Settings, Apps, Photos, set Transfer to Mac or PC to Keep Originals, then back up again.</p>}{r.failed?.length > 0 && <details><summary>{files(r.failed.length)} could not be copied</summary><ul className="kept">{r.failed.map(f => <li key={f.path}><span>{f.name}</span><small>{f.reason}</small></li>)}</ul></details>}{r.failedFolders > 0 && <p className="warn">{r.failedFolders === 1 ? 'One folder' : `${r.failedFolders} folders`} on the phone could not be read. Keep it unlocked and scan again.</p>}</div>;
}

// The same phone can come by cable and over Wi-Fi. That is one phone to a person, so it is one line on this page.
function merge(rows) {
  const out = []; for (const x of rows) { const k = (x.name || '').trim().toLowerCase(), same = !x.folder && k && out.find(y => !y.folder && y.wifi !== x.wifi && (y.name || '').trim().toLowerCase() === k); if (!same) { out.push(x); continue; }
    const rank = y => (y.running ? 8 : 0) + (y.ready ? 4 : 0) + (y.last ? 2 : 0) + (y.plan ? 1 : 0), [a, b] = rank(x) > rank(same) ? [x, same] : [same, x]; out[out.indexOf(same)] = { ...a, last: Math.max(a.last || 0, b.last || 0) || null, error: a.last && a.last >= (b.tried || 0) ? a.error : a.error || (b.last ? null : b.error), other: b }; }
  return out;
}
const TONE = { busy: 'busy', warn: 'warn', wait: 'wait', safe: 'safe' };
export function Backup({ app }) {
  const { p } = app, [open, setOpen] = useState(null), [aside, setAside] = useState(false), small = !!app.prefs.homeSmall;
  // The phone being looked at right now is known better than the last saved numbers.
  const rows = merge([...app.phones, ...app.devices.filter(d => d.folder && !app.phones.some(x => x.key === d.key)).map(d => ({ ...d, here: true, folder: true }))].filter(x => x.here || x.last || x.plan).map(x => { if (app.work?.kind === 'backup' && app.work.key === x.key) return { ...x, running: true }; if (p.device?.key !== x.key || !p.items || p.old) return x; const s = new Set(x.skip || []), w = p.items.filter(i => i.state === 'new' && !s.has(i.folder)).length, safe = p.items.filter(i => i.state === 'safe'); return { ...x, waiting: w, last: x.last || (x.folder && !w && safe.length ? Date.now() : null), free: x.free || safe.reduce((n, i) => n + i.size, 0) }; })).sort((a, b) => !!status(b).help - !!status(a).help || !!b.ready - !!a.ready);
  if (p.scanning && !p.items && !aside && !app.work) return <Scanning app={app} onMinimise={() => setAside(true)} />;
  const first = rows.map(x => ({ x, s: status(x) })).sort((a, b) => ['warn', 'busy', 'wait', 'safe', ''].indexOf(a.s.tone) - ['warn', 'busy', 'wait', 'safe', ''].indexOf(b.s.tone))[0], fold = <button className="ib fold" aria-expanded={!small} aria-label={small ? 'Show the panel' : 'Minimise the panel'} title={small ? 'Show' : 'Minimise'} onClick={() => app.setPrefs({ homeSmall: !small })}><Icon n={small ? 'expand' : 'minimise'} s={18} /></button>;
  return <section className="screen home"><Reels items={app.open} onOpen={app.openStory} /><Hero app={app} rows={rows} />
    <div className="home-body" data-small={small || undefined}>{app.done && !app.work && <Outcome r={app.done} />}{p.error && <ScanError p={p} />}
      {rows.length > 0 && (small ? <div className="home-panel pill"><button className="pill-main" onClick={() => app.setPrefs({ homeSmall: false })}><i data-tone={TONE[first.s.tone]} /><b>{first.x.name || 'Phone'}</b><span>{first.s.t}</span></button>{fold}</div>
        : <div className="home-panel"><div className="home-head"><h2>{rows.length > 1 ? 'Phones' : 'Phone'}</h2><button className="btn quiet" onClick={app.addPhone}><Icon n="plus" s={18} />Add</button>{fold}</div>
          <ul className="phones">{rows.map(x => { const s = status(x), on = open === x.key; return <li key={x.key} data-open={on || undefined}><div className="phone-row"><i className="dot" data-tone={TONE[s.tone]} /><div className="phone-name"><b>{x.name || 'Phone'}</b><small>{s.t}</small></div>
            {s.help ? <button className="btn" onClick={() => app.fix(x)}>Fix</button> : x.ready ? <button className="btn" disabled={!!app.job || x.running} onClick={() => app.backup(x.key)}>Back up</button> : null}
            {!x.folder && <button className="ib more" aria-expanded={on} aria-label={`Settings for ${x.name}`} onClick={() => setOpen(on ? null : x.key)}><Icon n="chevron" /></button>}</div>{on && <><p className="hint phone-plan">{planText(x.plan, x.wifi)}{x.other ? `. Also known ${x.other.wifi ? 'over Wi-Fi' : 'by cable'}.` : ''}</p><Details app={app} p={x} /></>}</li>; })}</ul></div>)}
      {app.year && <button className="roll-card" onClick={() => app.unroll()}><b>{app.year}, unrolled</b><small>Your year in pictures and numbers</small><Icon n="reel" s={26} /></button>}</div></section>;
}
