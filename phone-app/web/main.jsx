import '@fontsource-variable/bricolage-grotesque'; import '@fontsource-variable/hanken-grotesk'; import '../../src/ui/styles.css'; import './phone.css';
import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';
import { act, useNative, usePhotos } from './native.js';
import { GLOWS, Mark, Scene, applyLook, glowOf } from '../../src/ui/Look.jsx';
import { Story } from '../../src/ui/Story.jsx';
import { Viewer } from './Viewer.jsx';
import { Photos, Ticks } from './Photos.jsx';
export { Ticks };
import { Free } from './Free.jsx';
import { Scan } from './Scan.jsx';
import { Sort } from './Sort.jsx';
import { Reels } from '../../src/ui/Living.jsx';
import { BackupChoice, planText, wants, whatText } from '../../src/ui/Plan.jsx';
import { Unrolled, rewindsOf, yearOf } from '../../src/ui/Unrolled.jsx';
import { Hello, Invite, useInvite } from '../../src/ui/Invite.jsx';
import { A } from '../../src/ui/Gallery.jsx';
import { Private, Count, Dialog, Icon, MONTHS, calm, files, num, size, thumb, when } from '../../src/ui/lib.jsx';
import { name as NAME } from '../../src/name.json';

// Held upright, a phone is narrow: the globe stands further back so it fits from side to side.
const tall = innerWidth < innerHeight, far = tall ? Math.min(13.5, 5.6 * innerHeight / innerWidth * .98) : 7.6;
const VIEWS = { home: { x: 0, y: tall ? .2 : .1, z: far * .9, fade: 1, dive: true }, full: { x: 0, y: 0, z: far * .92, fade: 1, dive: true }, gate: { x: 0, y: .36, z: far, fade: 1 } }, TUNE = { drift: .76, sharp: 2, room: tall ? .95 : 1.42 };
export const n = v => Number(v) || 0;


function App() {
  // Everything to do with a laptop hangs on one switch. Off, the app behaves as if there were no such thing.
  const real = useNative(), link = real.prefs?.link ?? real.laptops.length > 0, s = useMemo(() => link ? real : { ...real, laptops: [] }, [real, link]), { rows, far, has: got } = usePhotos(s), has = r => link && got(r), [gone, setGone] = useState(() => new Set()), items = useMemo(() => (rows || []).filter(r => !gone.has(r[A.id])), [rows, gone]), [page, setPage] = useState('home'), [inside, setInside] = useState(false), [full, setFull] = useState(false), [story, setStory] = useState(null), [shot, setShot] = useState(null), [seen, setSeen] = useState(null), seeing = useRef(null), [sort, setSort] = useState(null), [roll, setRoll] = useState(false), [only, setOnly] = useState('all'), [gaze, setGaze] = useState(null), globe = useRef(null), [intro, setIntro] = useState(calm() ? '' : 'gather'), [later, setLater] = useState('');
  const prefs = useMemo(() => ({ glow: 'jade', theme: 'dark', ...s.prefs }), [JSON.stringify(s.prefs)]), setPrefs = p => act('prefs', JSON.stringify({ ...prefs, ...p }));
  const [looking, setLooking] = useState(null); // one photo of a group, seen whole
  useEffect(() => applyLook(prefs), [prefs]); useEffect(() => { ['t', 'r', 'b', 'l'].forEach((k, i) => document.documentElement.style.setProperty('--in-' + k, (s.insets?.[i] || 0) + 'px')); }, [String(s.insets)]);
  const laptop = s.laptops.find(l => l.here) || s.laptops[0], ask = !s.photos ? 'photos' : s.adding ? 'code' : real.prefs?.link === undefined && !real.laptops.length ? 'start' : s.laptops.length && !s.on ? 'off' : null, gate = ask && ask === later && !s.adding ? null : ask;
  // Everything except the backup works without a laptop, so nobody is asked for one.
  const shut = () => { if (s.adding) act('pair', ''); if (gate === 'start') setPrefs({ link: false }); setLater(gate); }, connect = () => { setLater(''); setPrefs({ link: true }); act('pair', '1'); };
  const setLink = on => { if (!on) { setPrefs({ link: false }); if (real.laptops.length && real.on) act('off'); } else if (real.laptops.length) { setPrefs({ link: true }); act('on'); } else connect(); };
  useEffect(() => { if (!ask) setLater(''); }, [ask]);
  // Photos someone does not want to be shown stay in the grid, and leave the globe, the stories, the year and Create.
  const hidden = useMemo(() => new Set(prefs.hidden || []), [prefs.hidden]), shown = useMemo(() => hidden.size ? items.filter(r => !hidden.has(r[A.id])) : items, [items, hidden]), hide = (id, on) => setPrefs({ hidden: on ? [...hidden, id] : [...hidden].filter(x => x !== id) });
  // The year also counts what has left this phone for the laptop, once each.
  const more = useMemo(() => { const here = new Set((rows || []).filter(r => !gone.has(r[A.id])).map(r => r[A.name] + '|' + r[A.size])); return far.filter(r => !here.has(r[A.name] + '|' + r[A.size])); }, [far, rows, gone]), whole = useMemo(() => more.length ? [...shown, ...more] : shown, [shown, more]);
  const spots = y => fetch(`/spots/${y}`).then(r => r.json()).then(x => ({ ...x, spots: [...x.spots, ...more.filter(r => r.spot && r[A.at].startsWith(y)).map(r => r.spot)] }));
  // Android asks before anything goes. What went disappears here at once; the phone's own list follows a moment later.
  const wait = useRef(null), bin = (ids, how = 'bin', then) => { wait.current = { ids, how, then, since: Date.now() }; act(how, ids.join()); }, [back30, setBack30] = useState(null);
  useEffect(() => { const w = wait.current, b = s.bin; if (!w || !b?.at || b.at < w.since) return; wait.current = null; if (!b.ok) return; if (w.how === 'unbin') setGone(g => { const x = new Set(g); w.ids.forEach(i => x.delete(i)); return x; }); else { setGone(g => new Set([...g, ...w.ids])); if (w.how === 'bin') setBack30(w.ids); } w.then?.(); }, [s.bin?.at]);
  useEffect(() => { if (!back30) return; const t = setTimeout(() => setBack30(null), 7000); return () => clearTimeout(t); }, [back30]);
  const safe = useMemo(() => items.filter(has).length, [items, has]), sent = useMemo(() => new Set(s.sent), [String(s.sent)]), state = r => has(r) ? 2 : sent.has(r[A.name]) ? 1 : 0;
  useEffect(() => { if (!intro) return; const t = setTimeout(() => setIntro(intro === 'gather' ? 'in' : ''), intro === 'gather' ? prefs.counted ? 2100 : 3400 : 900); if (intro === 'in' && items.length && !prefs.counted) setPrefs({ counted: 1 }); return () => clearTimeout(t); }, [intro, prefs.counted]);
  // A photo that the laptop has just confirmed flies onto the globe.
  const known = useRef(null), arrivals = useMemo(() => { const now = new Set(items.filter(has).slice(0, 400).map(r => r[A.id])), old = known.current; known.current = now; const id = old?.size && [...now].find(x => !old.has(x)); return id ? [{ src: thumb(id), id }] : []; }, [items, has]);
  const leave = useCallback(() => { globe.current?.inside(false); setFull(false); setInside(false); setGaze(null); }, []);
  // Android's back button: true when there was something here to go back from.
  const back = useRef(); back.current = () => { if (document.querySelector('dialog[open]')) { document.querySelector('dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true })); return true; } if (gate && gate !== 'photos') { shut(); return true; } if (invite) { answer(); return true; } if (roll || shot || story || looking) { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return true; } if (sort) { setSort(null); return true; } if (full || inside) { leave(); return true; } if (!dispatchEvent(new CustomEvent('goback', { cancelable: true }))) return true; if (page !== 'home') { setPage('home'); return true; } return false; };
  useEffect(() => { window.back = () => back.current(); const k = e => { if (e.key === 'Escape' && !story && !shot && !roll && !looking) back.current(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [story, shot, roll, looking]);
  // Create runs beside this app; the globe gives its memory back while the person is there.
  const [away, setAway] = useState(false); useEffect(() => { let t; window.away = on => { clearTimeout(t); if (on) t = setTimeout(() => setAway(true), 1200); else setAway(false); }; window.goPage = p => { leave(); setPage(p); }; return () => { clearTimeout(t); window.away = window.goPage = null; }; }, []);
  const open = useCallback((id, from) => { if (from) globe.current?.hide(id); setStory({ id, from }); }, []), bare = full || inside, view = gate ? 'gate' : page === 'home' ? bare ? 'full' : 'home' : page;
  const app = { s, whole, link, setLink, items, prefs, setPrefs, laptop, safe, state, setPage, connect, hidden, shown, bin, only, setOnly, sort: setSort, look: (id, list, pick) => setLooking({ id, list, pick }), enter: () => setTimeout(() => globe.current?.inside(true), 60), roll: () => setRoll(true), create: (about = '') => act('create', [[...hidden].join(), glowOf(prefs)[0].slice(1), about].join('|')), story: (list, id, from) => setStory({ list, id, from }) };
  const year = useMemo(() => yearOf(whole), [whole, new Date().getDate()]), [invite, answer] = useInvite({ year, ready: !gate && !bare && page === 'home' && !intro && !shot && !sort && !roll && !looking && !story && !away, home: page === 'home', prefs, setPrefs }), [hello, setHello] = useState(true);
  const lookList = useMemo(() => { if (!looking) return []; const m = new Map(items.map(r => [r[A.id], r])); return looking.list.map(i => m.get(i)).filter(Boolean); }, [looking, items]);
  const receipt = r => !laptop ? null : <p className="receipt" data-n={state(r)}>{state(r) === 2 ? <><Ticks n={2} />Received by your laptop</> : state(r) === 1 ? <><Ticks n={1} />Sent, being checked</> : <><Icon n="phone" s={17} />Only on this phone</>}</p>;
  const shotList = useMemo(() => { if (!shot) return []; const m = new Map(items.map(r => [r[A.id], r])); return shot.list.map(i => m.get(i)).filter(Boolean); }, [shot, items]);
  return <div className="phone" data-intro={intro || undefined} data-bare={(bare && page === 'home') || undefined} data-page={gate || page}>
    <Scene items={shown} page={away ? 'create' : view} prefs={prefs} arrivals={arrivals} live={!gate && page === 'home' && !shot && !sort && !roll && !looking} api={globe} views={VIEWS} tune={TUNE} onOpen={open} onInside={v => { setInside(v); if (v) setFull(true); }} onGaze={setGaze} />
    {intro === 'gather' && items.length > 0 && !gate && !prefs.counted && <div className="ph-opening" onPointerDown={() => { globe.current?.skip(); setIntro('in'); }}><strong><Count to={items.length} ms={2300} /></strong><span>moments on this phone</span></div>}
    {gate ? <Gate app={app} kind={gate} onClose={gate === 'photos' ? null : shut} /> : <main>{page === 'home' ? <Home app={app} bare={bare} gaze={gaze} onFull={() => setFull(true)} onLeave={leave} onInside={() => globe.current?.inside(true)} inside={inside} /> : page === 'free' ? <Free app={app} /> : page === 'photos' ? <Photos app={app} seen={seen} onOpen={(id, from, list) => setShot({ id, from, list: list.map(r => r[A.id]) })} loading={!rows} /> : <Settings app={app} />}</main>}
    {!gate && !bare && <nav className="tabs">{[['home', 'globe', 'Home'], ['photos', 'photos', 'Photos'], ['create', 'create', 'Create'], ['free', 'clean', 'Free up'], ['settings', 'settings', 'Settings']].map(([p, i, t]) => <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => { if (p === 'create') return app.create(); leave(); setPage(p); }}><Icon n={i} s={22} /><span>{t}</span></button>)}</nav>}
    {story && <Story list={story.list || shown} id={story.id} from={story.from} app={{ prefs, setPrefs, items }} spot={id => story.list ? story.from : page === 'home' ? globe.current?.spot(id) : null} where="phone" onLeave={() => {}} onClose={() => { globe.current?.hide(null); setStory(null); }} note={receipt} />}
    {shot && <Viewer list={shotList} id={shot.id} from={shot.from} note={receipt} only={r => laptop && !r.shot && state(r) !== 2 ? 'It is not on your laptop yet.' : ''} hidden={hidden} onHide={hide} onBin={bin} onAt={i => { seeing.current = i; }} onClose={() => { setSeen({ id: seeing.current, moved: seeing.current !== shot.id }); setShot(null); }} />}
    {sort && <Sort key={sort.kind} {...sort} rows={sort.rows(items)} state={state} laptop={laptop} look={app.look} onBin={bin} onClose={() => setSort(null)} />}
    {looking && <Viewer list={lookList} id={looking.id} note={receipt} hidden={hidden} pick={looking.pick} onClose={() => setLooking(null)} />}
    {gate === 'photos' && !s.asked && hello && <Hello line="Every photo you ever took." onEnd={() => setHello(false)} />}
    {invite && <Invite kind={invite} year={year} list={whole} onNo={() => answer()} onYes={() => answer(() => invite === 'unrolled' ? setRoll(true) : app.create('recap:' + year))} />}
    {roll && <Unrolled list={whole} year={year} spots={spots} onSave={(name, how, data) => act('picture', `${name}|${how}|${data}`)} onClose={() => setRoll(false)} />}
    {back30 && !sort && <p className="toast" role="status">{num(back30.length)} in the bin<button onClick={() => { bin(back30, 'unbin'); setBack30(null); }}>Undo</button></p>}
  </div>;
}

// What has to happen before photos can travel. One thing at a time.
function Gate({ app: { s, connect }, kind, onClose }) {
  const [scan, setScan] = useState(true), [cam, setCam] = useState(false); if (kind === 'code' && cam && !s.scanned) return <Scan onBack={() => { setCam(false); setScan(false); }} onCode={c => { act('scanned', c); setCam(false); }} />;
  const T = { photos: ['Your photos, all around you', 'A globe of them, a look back at your year, and quick ways to tidy up.'], off: [`${NAME} is resting`, s.failure || 'Your laptop cannot reach this phone until you turn it on.'], start: [`Do you use ${NAME} on a laptop?`, 'It can keep a checked copy of your photos over Wi-Fi. Everything else works without one, and you can change this in Settings.'], code: scan ? ['Meet your laptop', `On the laptop, open ${NAME} and choose Add a phone. Then scan the square it shows.`] : ['Type this code', `On the laptop, open ${NAME}, choose Add a phone, then Type a code instead.`] }[kind];
  return <section className="gate">{onClose && <button className="glass round shut" aria-label="Close" onClick={onClose}><Icon n="close" s={20} /></button>}<Mark s={46} build /><h1>{T[0]}</h1><p>{T[1]}</p>
    {kind === 'photos' && !s.asked && <Private lines={[['lock', 'They stay on this phone', `Unless you connect your own laptop, or share one yourself.`], ['nocloud', 'No account and no cloud', 'There is no server that could see them.'], ['eyeoff', 'No ads and no tracking', `${NAME} never reports what you do.`]]} />}
    {kind === 'photos' && (s.asked ? <><p className="warn">Access is not complete yet. Open Permissions, then Photos and videos, and choose Always allow all.</p><button className="big" onClick={() => act('appsettings')}>Open settings</button><button className="plain" onClick={() => act('photos')}>Ask again</button></> : <><button className="big" onClick={() => act('photos')}>Allow photos and videos</button><small>Choose Allow all when Android asks.</small></>)}
    {kind === 'start' && <><button className="big" onClick={onClose}>Just this phone</button><button className="plain" onClick={connect}>Connect my laptop</button></>}
    {kind === 'off' && <button className="big" onClick={() => act('on')}>Turn on</button>}
    {kind === 'code' && (s.wifi ? s.scanned ? <><p className="wait" role="status"><i />Code read. Your laptop connects in a few seconds.</p><button className="plain" onClick={onClose}>Cancel</button></> : scan ? <><button className="big" onClick={() => setCam(true)}><Icon n="scan" />Scan the laptop</button><button className="plain" onClick={() => setScan(false)}>Type a code instead</button><small>Both need to be on the same Wi-Fi.</small></> : <><output className="ph-code" aria-label={`Code ${(s.code || '').split('').join(' ')}`}>{(s.code || '········').match(/.{4}/g).map((x, i) => <span key={i}>{x}</span>)}</output><small>Both need to be on the same Wi-Fi. If the laptop asks for an address, it is {s.wifi}.</small><button className="plain" onClick={() => setScan(true)}>Scan instead</button><button className="plain" onClick={onClose}>Cancel</button></> : <><p className="warn">This phone is not on Wi-Fi.</p><button className="big" onClick={() => act('wifi')}>Open Wi-Fi settings</button></>)}
  </section>;
}

// The settings of the backup: what was changed here and has not reached the laptop yet, or what the laptop last said.
export const planOf = l => { const st = l.status, w = l.asks.plan?.split(','); return w ? { mode: w[0], hours: +w[1] || 6, time: w[2], day: +w[3] || 0, charging: w[4] === '1', what: w[5] || st['plan.what'] || 'all', at: n(w[6]) } : { mode: st['plan.mode'] || 'off', hours: n(st['plan.hours']) || 6, time: st['plan.time'] || '21:00', day: n(st['plan.day']), charging: !!st['plan.charging'], what: st['plan.what'] || 'all', at: n(st['plan.at']) }; };
// `at` is always later than the change before it, so a slow clock cannot make this one look old.
const sendPlan = (l, p, battery) => { act('ask', `${l.hash}|plan|${[p.mode, p.hours, p.time, p.day, p.charging ? 1 : 0, p.what, Math.max(Date.now(), planOf(l).at + 1)].join()}`); if (p.mode !== 'off' && !battery) act('battery'); };

function Home({ app, bare, gaze, onFull, onLeave, onInside, inside }) {
  const { s, items, laptop: l } = app; const st = l?.status || {}, wait = !!l?.asks.backup, on = s.sending || !!st.running, row = gaze && items.find(r => r[A.id] === gaze), what = l && planOf(l).what;
  const left = useMemo(() => l ? items.filter(r => app.state(r) !== 2 && wants(what, !!r[A.video], r[A.size])).length : 0, [items, l?.got, what, s.sent?.length]);
  if (bare) return <div className="around"><button className="glass" onClick={onLeave}><Icon n="left" s={18} />Back</button><b>{row ? `${MONTHS[+row[A.at].slice(5, 7) - 1]} ${row[A.at].slice(0, 4)}` : ''}</b>{!inside && <button className="glass" onClick={onInside}>Go inside</button>}<p><i data-way={inside ? 'out' : 'in'} aria-hidden="true" />{inside ? 'Pinch to step out, drag to look around' : 'Spread two fingers to go inside'}</p></div>;
  if (!l || !s.on) return <Alone app={app} onFull={onFull} />;
  const line = s.sending && s.files ? `${files(s.files)} sent, ${size(s.bytes)}` : on ? 'Copying to your laptop.' : !s.wifi ? 'This phone is not on Wi-Fi.' : !l.here ? 'Your laptop is away.' : st.hold === 'charger' ? 'Waiting for the charger.' : st.error && !on ? explain(st.error) : !items.length ? 'Your laptop is connected.' : left ? n(st.last) ? `New photos since the last backup ${when(n(st.last))}.` : 'Nothing is backed up yet.' : 'All backed up.';
  return <section className="ph-home"><Top app={app} onFull={onFull} />
    <div className="says"><Moments items={items}><button className="small" disabled={on || wait || !l.here} onClick={() => act('ask', `${l.hash}|backup|${Date.now()}`)}><Icon n="backup" s={18} />{on ? 'Backing up' : wait ? 'Asking' : 'Back up'}</button></Moments>
      <p className="quiet" role="status" data-away={!l.here || undefined}><i />{line}</p><Look app={app} /></div></section>;
}
const Top = ({ app, onFull }) => <header><b>{NAME}</b><button className="glass" onClick={() => { onFull(); app.enter(); }}><Icon n="globe" s={18} />Go inside</button><button className="glass round" aria-label="Full screen globe" onClick={onFull}><Icon n="expand" s={19} /></button></header>;
// Home for someone without a laptop, before one is connected, or while the person has turned the backup off.
function Alone({ app, onFull }) {
  const { items, laptop: l } = app;
  return <section className="ph-home"><Top app={app} onFull={onFull} />
    <div className="says"><Moments items={items} off={!!l} />
      {!l && app.link && <div className="do"><button className="big" onClick={app.connect}><Icon n="scan" />Connect my laptop</button><p className="quiet" data-away><i />No laptop is connected yet, so nothing is backed up.</p></div>}
      <Look app={app} />{l && <div className="do"><button className="big" onClick={() => act('on')}><Icon n="backup" />Turn backup on</button></div>}</div></section>;
}
export const KINDS = { shots: { title: 'Screenshots', rows: l => l.filter(r => r.shot) }, big: { title: 'Big files', rows: l => l.filter(r => r[A.size] >= 50e6).sort((a, b) => b[A.size] - a[A.size]) } };
const Moments = ({ items, off, children }) => { const first = items.findLast?.(r => !r[A.undated])?.[A.at] || items.at(-1)?.[A.at]; const h = <h1>{items.length ? `${num(items.length)} moments` : 'Ready when you are'}</h1>; return children ? <div className="count-row">{h}{children}</div> : <>{h}<p>{off ? 'Backup to your laptop is off.' : items.length ? `Going back to ${MONTHS[+first.slice(5, 7) - 1]} ${first.slice(0, 4)}.` : 'Photos you take show up here.'}</p></>; };
// Something to look at: this day in earlier years, the year from 15 December on, and a rewind of the year or of last month.
function Look({ app }) {
  const y = yearOf(app.whole), seen = app.prefs.asked1 === y, films = useMemo(() => rewindsOf(app.shown, yearOf(app.shown)), [app.shown]);
  return <div className="look-at"><Reels items={app.shown} onOpen={app.story} />{y && !seen && <button className="card roll" onClick={() => { app.setPrefs({ asked1: y }); app.roll(); }}><b>{y}, unrolled</b><span>Your year in pictures and numbers</span></button>}{(films.length > 0 || (y && seen)) && <div className="around-now">{films.map(f => <button className="small" key={f.about} onClick={() => { if (y) app.setPrefs({ asked2: y }); app.create('recap:' + f.about); }}><Icon n="play" s={18} />{f.label}</button>)}{y && seen && <button className="small red" onClick={app.roll}><Icon n="reel" s={18} />{y}, unrolled</button>}</div>}</div>;
}
export const explain = e => ({ DEVICE_GONE: 'The connection dropped during the last backup. It goes on by itself.', NO_SPACE: 'Your laptop is full.', BUSY: 'Your laptop is busy with something else.' })[e] || e;

function Settings({ app: { s, link, setLink, prefs, setPrefs, connect, hidden, setOnly, setPage } }) {
  const [drop, setDrop] = useState(null), [pick, setPick] = useState(null);
  return <section className="page-of setup"><h1>Settings</h1>
    {link && !s.laptops.length && <div className="box"><h2>No laptop connected</h2><p>Open {NAME} on your laptop, choose Add a phone, and scan the square it shows.</p><button className="big" onClick={connect}><Icon n="scan" />Connect my laptop</button></div>}
    {s.laptops.map(l => { const plan = planOf(l); return <div className="box" key={l.hash}><h2>{l.name}<small>{l.here ? 'Connected' : 'Away'}</small></h2>
      <button className="line" onClick={() => setPick({ l, step: 0 })}><span>When to back up<small>{planText(plan)}</small></span><Icon n="right" /></button>
      <button className="line" onClick={() => setPick({ l, step: 1 })}><span>What to back up<small>{whatText(plan.what)}</small></span><Icon n="right" /></button>
      {l.asks.plan && !l.here && <p className="hint">Your laptop takes this over when it is back on this Wi-Fi.</p>}
      {!s.battery && plan.mode !== 'off' && <button className="line" onClick={() => act('battery')}><span>Keep going with the screen off<small>Android pauses apps unless you allow it</small></span><Icon n="right" /></button>}{!s.notes && <button className="line" onClick={() => act('notes')}><span>Turn on notifications</span><Icon n="right" /></button>}
      {!s.on && <button className="line" onClick={() => act('on')}><span>Turn backup on</span><Icon n="right" /></button>}
      <button className="line quiet-red" onClick={() => setDrop(l)}>Remove this laptop</button></div>; })}
    <div className="box"><h3>Colour</h3><div className="lights">{Object.entries(GLOWS).map(([k, [t]]) => { const [a, b] = glowOf({ glow: k }); return <button key={k} aria-label={t} aria-pressed={prefs.glow === k} style={{ '--x': a, '--y': b }} onClick={() => setPrefs({ glow: k })} />; })}<label data-own aria-label="Your own colour"><input type="color" value={prefs.own || '#C99BFF'} onChange={e => setPrefs({ glow: 'own', own: e.target.value })} /><Icon n="plus" s={18} /></label></div></div>
    <div className="box list">
      {hidden.size > 0 && <button className="line" onClick={() => { setOnly('hidden'); setPage('photos'); }}><span>Hidden photos<small>{num(hidden.size)} kept off the globe and stories</small></span><Icon n="right" /></button>}
      <label className="line"><span>Use with a laptop<small>{link ? 'Backup over Wi-Fi and freeing up space' : 'Off. Everything stays on this phone'}</small></span><input type="checkbox" role="switch" checked={link} onChange={e => setLink(e.target.checked)} /></label>
      {link && s.laptops.length > 0 && <button className="line" onClick={connect}><span>Connect another laptop</span><Icon n="right" /></button>}
      <button className="line" onClick={() => act('giveapp')}><span>Give {NAME} to a friend<small>Sends the app itself. It works without a laptop.</small></span><Icon n="share" /></button>
      </div>
    <p className="tiny">{NAME} {s.version}. {s.laptops.length ? 'Photos travel only between this phone and your own laptop.' : 'Your photos stay on this phone.'}</p>
    {pick && <BackupChoice plan={planOf(pick.l)} step={pick.step} wifi title={pick.l.name} onSave={p => sendPlan(pick.l, p, s.battery)} onClose={() => setPick(null)} />}
    {drop && <Dialog title={`Remove ${drop.name}?`} onClose={() => setDrop(null)}><p>It can no longer see this phone. Photos already on the laptop stay there.</p><div className="dialog-actions"><button className="btn" onClick={() => setDrop(null)}>Keep it</button><button className="btn danger" onClick={() => { act('forget', drop.hash); setDrop(null); }}>Remove</button></div></Dialog>}
  </section>;
}
createRoot(document.getElementById('root')).render(<App />);
