import '@fontsource-variable/bricolage-grotesque'; import '@fontsource-variable/hanken-grotesk'; import '../../src/ui/styles.css'; import '../../phone-app/web/phone.css'; import './web.css';
import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bigOf, canShare, download, file, give, inApp, installed, isAndroid, isChromeIos, isNew, isMac, isPad, isPhone, isSafari, touch } from './native.js';
import { add, allowed, canFolder, folders, kv, link, list, look, open as openStore, pickFolder, remove, room, rowOf, thumbOf, usable, viewOf } from './store.js';
import { GLOWS, Mark, Scene, applyLook, glowOf } from '../../src/ui/Look.jsx';
import { Story } from '../../src/ui/Story.jsx';
import { Unrolled, yearOf, fewOf } from '../../src/ui/Unrolled.jsx';
import { A } from '../../src/ui/Gallery.jsx';
import { Private, Count, Dialog, Icon, MONTHS, calm, num, size, thumb } from '../../src/ui/lib.jsx';
import { Viewer } from '../../phone-app/web/Viewer.jsx';
import { Photos } from '../../phone-app/web/Photos.jsx';
import { name as NAME } from '../../src/name.json';

const tall = innerWidth < innerHeight, far = tall ? Math.min(13.5, 5.6 * innerHeight / innerWidth * .98) : 7.6, wide = !tall && innerWidth > 900;
const VIEWS = { home: { x: wide ? .42 : 0, y: tall ? .4 : .1, z: far * .9, fade: 1, dive: true }, full: { x: 0, y: 0, z: far * .92, fade: 1, dive: true }, gate: { x: wide ? .42 : 0, y: tall ? .36 : .1, z: far, fade: 1 } }, TUNE = { sharp: touch ? 2 : 1.5, room: tall ? .95 : 1.42 };
const toRow = r => Object.assign([r.id, r.at, r.id[0] === 'v' ? 1 : 0, r.w || 3, r.h || 4, 0, r.secs, r.name, r.size, r.color, 1, null, null, null, r.undated], { shot: r.shot });
const NEED = 6, DEVICE = isPhone ? 'iPhone' : isPad ? 'iPad' : isMac ? 'Mac' : isAndroid ? 'phone' : 'device', AWAY = `It leaves ${NAME} only. The original stays where it is on your ${DEVICE}.`;

function App({ first, saved }) {
  const [rows, setRows] = useState(first), [prefs, setP] = useState({ glow: 'jade', theme: 'dark', ...saved }), [page, setPage] = useState('home'), [full, setFull] = useState(false), [inside, setInside] = useState(false), [gaze, setGaze] = useState(null), [story, setStory] = useState(null), [shot, setShot] = useState(null), [seen, setSeen] = useState(null), seeing = useRef(null), [roll, setRoll] = useState(false), [only, setOnly] = useState('all'), [intro, setIntro] = useState(calm() || !first.length ? '' : 'gather'), globe = useRef(null);
  const [work, setWork] = useState(null), [note, setNote] = useState(null), [ready, setReady] = useState(null), [how, setHow] = useState(false), [adding, setAdding] = useState(false), [drop, setDrop] = useState(false), [make, setMake] = useState(false), stop = useRef(false), [offer, setOffer] = useState(window.offer || null), [app, setApp] = useState(installed()), [later, setLater] = useState(false), [place, setPlace] = useState(() => !installed() && placed() ? 'done' : '');
  const items = useMemo(() => rows.map(toRow), [rows]), hidden = useMemo(() => new Set(prefs.hidden || []), [prefs.hidden]), shown = useMemo(() => hidden.size ? items.filter(r => !hidden.has(r[A.id])) : items, [items, hidden]);
  const setPrefs = p => setP(o => { const n = { ...o, ...p }; kv.set('prefs', n).catch(() => {}); return n; }), hide = (id, on) => setPrefs({ hidden: on ? [...hidden, id] : [...hidden].filter(x => x !== id) });
  useEffect(() => applyLook(prefs), [prefs]); useEffect(() => { window.ready = setReady; window.onoffer = e => { setOffer(e); placed(false); setPlace(p => p === 'done' ? '' : p); }; const f = () => { setApp(true); setHow(false); if (!installed()) { placed(true); setPlace('done'); } }, m = matchMedia('(display-mode: standalone)'), g = () => { if (m.matches) { setApp(true); setPlace(''); } }; addEventListener('appinstalled', f); m.addEventListener('change', g); return () => { removeEventListener('appinstalled', f); m.removeEventListener('change', g); }; }, []);
  // Some browsers never say that they have finished, so the page does not wait for ever.
  useEffect(() => { if (place !== 'installing') return; const t = setTimeout(() => { placed(true); setPlace('done'); }, 20000); return () => clearTimeout(t); }, [place]);
  useEffect(() => { if (!intro) return; const t = setTimeout(() => setIntro(intro === 'gather' ? 'in' : ''), intro === 'gather' ? 3400 : 900); return () => clearTimeout(t); }, [intro]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), Math.max(9000, note.length * 90)); return () => clearTimeout(t); }, [note]);
  // The screen stays on while photos come in, because a phone stops the page when it goes dark.
  const take = async files => {
    const l = [...files].filter(usable); setAdding(false); if (work && !work.look) return; const none = [...files].filter(f => !f.size && /^(image|video)\//.test(f.type)).length; if (!l.length) return files.length && setNote(none ? CLOUD(none) : 'There are no photos or videos in there.'); stop.current = false; let lock, last = 0, first = !list().length; kv.set('busy', l.length).catch(() => {}); const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may go dark */ } }, seen = () => { if (!document.hidden) awake(); }; awake(); document.addEventListener('visibilitychange', seen);
    try { const s = await add(l, s => { setWork(s); if ((first && s.added) || performance.now() - last > 1800) { if (s.added) first = false; last = performance.now(); setRows(list()); } }, () => stop.current); setNote([s.added ? `${num(s.added)} added.` : 'Nothing new.', s.same && `${num(s.same)} ${s.same === 1 ? 'was' : 'were'} here already.`, s.away + none > 0 && CLOUD(s.away + none), s.failed > s.away && (s.heic ? `${num(s.failed - s.away)} could not be opened. This browser cannot read HEIC photos${isAndroid ? ', but the Android app can' : ''}.` : `${num(s.failed - s.away)} could not be opened.`), s.undated && `${num(s.undated)} ${s.undated === 1 ? 'has' : 'have'} no date and ${s.undated === 1 ? 'is' : 'are'} left out of your year.`, s.full && `This ${DEVICE} has no more room for ${NAME}.`].filter(Boolean).join(' ')); }
    catch { setNote(`${NAME} could not keep these photos. In a private window the browser does not allow it, so open it in a normal one.`); } finally { document.removeEventListener('visibilitychange', seen); lock?.release().catch(() => {}); kv.set('busy', 0).catch(() => {}); setWork(null); setRows(list()); }
  }, taking = useRef(); taking.current = take;
  // A folder that was chosen once is looked through again at every start, so new photos come in by themselves.
  const [dirs, setDirs] = useState([]), [shut, setShut] = useState(false);
  const search = async (l, again) => { if (work || !l.length) return; stop.current = false; setWork({ look: 0 }); let f = []; try { await link(); f = await look(l, { again, stopped: () => stop.current, tell: n => setWork({ look: n }) }); } catch { /* the folder is gone */ } if (f.length && !stop.current) return take(f); setWork(null); if (!again) setNote('Nothing new in there.'); };
  const fromFolder = async () => { let h; try { h = await pickFolder(); } catch (e) { if (e.name !== 'AbortError') setNote('This folder cannot be opened. Choose DCIM or Pictures instead.'); return; } setAdding(false); setDirs(await folders()); if ((await allowed([h], true)).length) search([h]); };
  const refresh = async () => { setShut(false); const l = await allowed(dirs, true); if (l.length) search(l, true); };
  useEffect(() => { folders().then(async l => { const cut = await kv.get('busy').catch(() => 0); if (cut) { kv.set('busy', 0).catch(() => {}); if (!l.length) setNote(`Your ${DEVICE} closed ${NAME} while it was adding photos. What came in is here. Choose the same photos again, and only the missing ones are added.`); } setDirs(l); const ok = await allowed(l); if (ok.length) search(ok, true); else setShut(l.length > 0); }).catch(() => {}); }, []);
  useEffect(() => { if (touch) return; let deep = 0; const has = e => e.dataTransfer?.types?.includes('Files'), on = e => { if (has(e)) { e.preventDefault(); if (e.type === 'dragenter') { deep++; setDrop(true); } } }, off = e => { if (has(e) && --deep <= 0) { deep = 0; setDrop(false); } }, get = async e => { if (!has(e)) return; e.preventDefault(); deep = 0; setDrop(false); taking.current(await dropped(e.dataTransfer)); }; addEventListener('dragenter', on); addEventListener('dragover', on); addEventListener('dragleave', off); addEventListener('drop', get); return () => { removeEventListener('dragenter', on); removeEventListener('dragover', on); removeEventListener('dragleave', off); removeEventListener('drop', get); }; }, []);
  const bin = async ids => { await remove(ids); setRows(list()); if (hidden.size) setPrefs({ hidden: [...hidden].filter(i => !ids.includes(i)) }); };
  const leave = useCallback(() => { globe.current?.inside(false); setFull(false); setInside(false); setGaze(null); }, []), open = useCallback((id, from) => { if (from) globe.current?.hide(id); setStory({ id, from }); }, []);
  useEffect(() => { const k = e => { if (e.key === 'Escape' && !story && !shot && !roll && !document.querySelector('dialog[open]')) { if (make) setMake(false); else if (full || inside) leave(); else setPage('home'); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  // The editor runs in its own frame and reads the same photos. The globe rests meanwhile, to leave it the memory.
  useEffect(() => { window.dumpy = { list: () => shown.map(r => [r[A.id], new Date(r[A.at]).getTime(), r[A.w], r[A.h], (r.shot ? 'Pictures/Screenshots/' : 'DCIM/') + r[A.name], r[A.name], 0, r[A.undated]]).filter(r => !r.pop()), thumb: thumbOf, big: bigOf, film: viewOf, leave: () => setMake(false) }; }, [shown]);
  // The newest one taken in flies onto the globe.
  const arrivals = useMemo(() => { const r = work?.added && rows.reduce((a, b) => b.id.slice(1) > a.id.slice(1) ? b : a, rows[0] || { id: 'p' }); return r?.at ? [{ src: thumbOf(r.id), id: r.id }] : []; }, [rows]);
  const gate = !!place || (!items.length && !work), bare = (full || inside) && page === 'home', view = make ? 'create' : gate ? 'gate' : page === 'home' ? bare ? 'full' : 'home' : page, install = !app && (touch || (isMac && isSafari) || offer);
  const askInstall = async () => { if (!offer) return gate ? setPlace('how') : setHow(true); offer.prompt(); const r = await offer.userChoice; if (r.outcome === 'accepted') { setApp(true); if (!installed()) setPlace(p => p || 'installing'); } setOffer(null); };
  // Asked again after a week, not at every visit.
  const [nudge, setNudge] = useState(() => Date.now() > +(prefs.nudge || 0)), calmDown = () => { setNudge(false); setPrefs({ nudge: Date.now() + 6048e5 }); };
  const shotList = useMemo(() => { if (!shot) return []; const m = new Map(items.map(r => [r[A.id], r])); return shot.list.map(i => m.get(i)).filter(Boolean); }, [shot, items]), row = gaze && items.find(r => r[A.id] === gaze), oldest = items.at(-1)?.[A.at], few = fewOf(shown, NEED), y = yearOf(shown) || (few?.n >= NEED ? few.year : null), short = !y && !work && items.length > 0;
  const adder = <button className="glass add" onClick={() => setAdding(true)} disabled={!!work}><Icon n="plus" s={18} />Add photos</button>;
  return <div className="phone web" data-intro={intro || undefined} data-bare={bare || undefined} data-wide={!touch || undefined}>
    <Scene items={shown} page={view} prefs={prefs} arrivals={arrivals} live={!gate && page === 'home' && !shot && !roll && !make} api={globe} views={VIEWS} tune={TUNE} onOpen={open} onInside={v => { setInside(v); if (v) setFull(true); }} onGaze={setGaze} />
    {intro === 'gather' && <div className="ph-opening" onPointerDown={() => { globe.current?.skip(); setIntro('in'); }}><strong><Count to={items.length} ms={2300} /></strong><span>moments, all yours</span></div>}
    {place ? <Place step={place} onHere={() => { setPlace(''); setLater(true); }} /> : gate ? <Welcome install={install && !later} onInstall={askInstall} onLater={() => setLater(true)} onFiles={take} onFolder={fromFolder} /> : <main>
      {page === 'home' ? bare ? <div className="around"><button className="glass" onClick={leave}><Icon n="left" s={18} />Back</button><b>{row ? `${MONTHS[+row[A.at].slice(5, 7) - 1]} ${row[A.at].slice(0, 4)}` : ''}</b>{!inside && <button className="glass" onClick={() => globe.current?.inside(true)}>Go inside</button>}<p><i data-way={inside ? 'out' : 'in'} aria-hidden="true" />{inside ? touch ? 'Pinch to step out, drag to look around' : 'Scroll back to step out, drag to look around' : touch ? 'Spread two fingers to go inside' : 'Scroll to go inside'}</p></div>
        : <section className="ph-home"><header><b>{NAME}</b><button className="glass" onClick={() => { setFull(true); setTimeout(() => globe.current?.inside(true), 60); }}><Icon n="globe" s={18} />Go inside</button><button className="glass round" aria-label="Full screen globe" onClick={() => setFull(true)}><Icon n="expand" s={19} /></button></header><div className="says"><h1>{items.length ? `${num(items.length)} ${items.length === 1 ? 'moment' : 'moments'}` : 'On their way'}</h1><p>{oldest ? `Going back to ${MONTHS[+oldest.slice(5, 7) - 1]} ${oldest.slice(0, 4)}.` : 'The first ones show up here in a second.'}</p>
          <div className="cards" key={y || short ? 1 : 0}>{y && <button className="card roll" onClick={() => setRoll(true)}><b>{y}, unrolled</b><span>Your year in pictures and numbers</span></button>}{short && <button className="card roll" onClick={() => setAdding(true)}><b>Your year, unrolled</b><span>{few ? `Add ${NEED - few.n} more from ${few.year} to see it` : 'Your photos have no date, so add some that do'}</span></button>}<button className="card" onClick={() => setMake(true)}><span className="fan" aria-hidden="true">{shown.slice(0, 3).map(r => <img key={r[A.id]} src={thumb(r[A.id])} alt="" />)}</span><b>Make something to post</b><span>Rewind videos and carousels</span></button></div><div className="do">{adder}{install && <button className="glass" onClick={askInstall}><Icon n="backup" s={18} />Install {NAME}</button>}</div></div></section>
        : page === 'photos' ? <Photos app={{ items, state: () => 0, safe: 0, laptop: null, only, setOnly, hidden }} seen={seen} onOpen={(id, from, l) => setShot({ id, from, list: l.map(r => r[A.id]) })} tail={adder} /> : <Settings {...{ prefs, setPrefs, hidden, items, install, askInstall, bin, app, dirs, noDirs: () => { kv.set('folders', []); setDirs([]); setShut(false); setNote(`${NAME} no longer looks there. The photos stay.`); }, refresh }} onHidden={() => { setOnly('hidden'); setPage('photos'); }} />}</main>}
    {!gate && !bare && !make && <nav className="tabs">{[['home', 'globe', 'Home'], ['photos', 'photos', 'Photos'], ['create', 'create', 'Create'], ['settings', 'settings', 'Settings']].map(([p, i, t]) => <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => { if (p === 'create') return setMake(true); leave(); setPage(p); }}><Icon n={i} s={22} /><span>{t}</span></button>)}</nav>}
    {make && <iframe className="maker" title="Create" src={`create/index.html?a=${encodeURIComponent(glowOf(prefs)[0].slice(1))}`} allow="web-share; screen-wake-lock" />}
    {story && <Story list={shown} id={story.id} from={story.from} app={{ prefs, setPrefs, items }} spot={id => page === 'home' ? globe.current?.spot(id) : null} where="phone" onLeave={() => {}} onClose={() => { globe.current?.hide(null); setStory(null); }} note={() => null} />}
    {shot && <Viewer list={shotList} id={shot.id} from={shot.from} away={AWAY} hidden={hidden} onHide={hide} onBin={bin} onAt={i => { seeing.current = i; }} onClose={() => { setSeen({ id: seeing.current, moved: seeing.current !== shot.id }); setShot(null); }} />}
    {roll && <Unrolled list={shown} year={y} spots={async year => ({ left: 0, spots: shown.map(r => rowOf(r[A.id])).filter(r => r && r.lat !== undefined && !r.undated && r.at.startsWith(year)).map(r => [r.id, r.lat, r.lon]) })} onSave={async (name, k, data) => { const b = Uint8Array.from(atob(data), c => c.charCodeAt(0)); await give([file(new Blob([b], { type: 'image/jpeg' }), name + '.jpg')], k); }} onClose={() => setRoll(false)} />}
    {work && <div className="taking" role="status"><i style={{ '--p': work.all ? work.done / work.all : 0 }} /><p><b>{work.look != null ? `Looking for photos${work.look ? `, ${num(work.look)} so far` : ''}` : `Adding ${num(work.done)} of ${num(work.all)}`}</b><span>Keep {NAME} open</span></p><button className="glass" onClick={() => { stop.current = true; }}>Stop</button></div>}
    {note && !work && <p className="toast" role="status"><span>{note}</span><button onClick={() => setNote(null)}>OK</button></p>}
    {shut && !gate && !bare && !make && !work && !note && page === 'home' && !intro && <p className="toast nudge" role="status"><span>Look for new photos in your folder?</span><button onClick={refresh}>Look now</button><button className="no" onClick={() => setShut(false)}>Later</button></p>}
    {nudge && !shut && install && !gate && !bare && !make && !work && !note && page === 'photos' && !shot && !intro && <p className="toast nudge" role="status"><span>Keep {NAME} on your {DEVICE}. It opens like an app, without internet.</span><button onClick={() => { calmDown(); askInstall(); }}>Install</button><button className="no" onClick={calmDown}>Later</button></p>}
    {drop && <div className="dropping"><b>Let go to add them</b></div>}
    {adding && <Dialog title="Add photos" onClose={() => setAdding(false)}><p>{tip()}</p><Pick onFiles={take} onFolder={fromFolder} /></Dialog>}
    {ready && <Dialog title={ready.length > 1 ? `${ready.length} files are ready` : 'Ready'} onClose={() => setReady(null)}>{ready[0].type.startsWith('image/') && <Preview f={ready[0]} />}<div className="dialog-actions">{canShare(ready) ? <button className="btn primary" onClick={async () => { try { await navigator.share({ files: ready }); setReady(null); } catch { /* stays open for another try */ } }}>Save or share</button> : <button className="btn primary" onClick={() => { download(ready); setReady(null); }}>Save</button>}</div></Dialog>}
    {how && <How onClose={() => setHow(false)} />}
  </div>;
}
const CLOUD = n => `${num(n)} did not arrive, often because ${n === 1 ? 'it is' : 'they are'} only in the cloud. Download ${n === 1 ? 'it' : 'them'} to your ${DEVICE} in your photos app, then add ${n === 1 ? 'it' : 'them'} again.`;
const tip = () => isAndroid && canFolder ? 'For all your photos: open the DCIM folder, tap Use this folder, then Allow. New photos then come in when you open the app.' : isPhone || isPad ? 'Slide your finger over the photos to choose many at once. For the map of your year, tap Options first and leave Location on.' : isMac ? 'Choose files or a whole folder, or drag photos here straight from the Photos app.' : 'Choose files or a whole folder, or drag them into this window.';
function Preview({ f }) { const [u, set] = useState(''); useEffect(() => { const x = URL.createObjectURL(f); set(x); return () => URL.revokeObjectURL(x); }, [f]); return u ? <img className="ready" src={u} alt="" /> : null; }

// The system's own picker hands the photos over. Nothing else on the device can be seen.
function Pick({ onFiles, onFolder, plain }) {
  const a = useRef(), b = useRef(), got = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) onFiles(l); };
  // Android's own photo picker stops at 100, so there the whole folder comes first.
  const whole = onFolder && canFolder ? onFolder : () => b.current.click(), all = isAndroid && !inApp;
  return <div className="pick">{all && <button className="big" onClick={whole}><Icon n="photos" s={20} />Add all my photos</button>}<button className={!all ? 'big' : plain ? 'plain' : 'glass'} onClick={() => a.current.click()}>{!all && <Icon n="photos" s={20} />}{all ? 'Choose some, up to 100 at once' : 'Choose photos'}</button>{!touch && <button className={plain ? 'plain' : 'glass'} onClick={whole}>Choose a folder</button>}
    <input ref={a} type="file" accept="image/*,video/*" multiple hidden onChange={got} data-pick="files" /><input ref={b} type="file" webkitdirectory="" multiple hidden onChange={got} data-pick="folder" /></div>;
}
async function dropped(t) {
  const entries = [...t.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean), out = []; if (!entries.length) return [...t.files]; const loose = [...t.files];
  const walk = async e => { if (e.isFile) return new Promise(ok => e.file(f => { out.push(f); ok(); }, () => ok())); const r = e.createReader(); for (;;) { const l = await new Promise(ok => r.readEntries(ok, () => ok([]))); if (!l.length) return; for (const x of l) await walk(x); } };
  for (const e of entries) await walk(e); return out.length ? out : loose;
}

// Installed web apps on Apple devices keep their own photos, apart from Safari's. So installing comes before adding.
const LINES = [['lock', `They never leave this ${DEVICE}`, 'Everything happens right here. Nothing is uploaded.'], ['nocloud', 'No account and no cloud', 'There is no server that could see your photos.'], ['eyeoff', 'No ads and no tracking', `${NAME} never reports what you do.`]];
function Welcome({ install, onInstall, onLater, onFiles, onFolder }) {
  if (inApp) return <section className="gate"><Mark s={46} build /><h1>Open this in {isAndroid ? 'Chrome' : 'Safari'} first</h1><p>You are inside another app's small browser. It cannot install {NAME} or keep your photos.</p><How bare /><Copy /><button className="plain" onClick={onLater} hidden={!install}>Just try it here</button>{!install && <Pick onFiles={onFiles} plain />}</section>;
  return <section className="gate"><Mark s={46} build /><h1>{install ? `Put ${NAME} on your ${DEVICE} first` : 'Your photos, all around you'}</h1>
    {install ? <><p>It opens like any other app, works without internet, and keeps your photos.</p><Private lines={LINES} /><button className="big" onClick={onInstall}>{window.offer ? `Install ${NAME}` : 'Show me how'}</button><button className="plain" onClick={onLater}>Just try it here</button>{!isAndroid && isSafari && <small>Photos you add in the browser do not move to the installed app.</small>}</>
      : <><p>Choose some, and they become a globe, a look back at your year, and videos to post.</p><Private lines={LINES} /><Pick onFiles={onFiles} onFolder={onFolder} plain /><small>{tip()}</small></>}</section>;
}
// After installing, the next step is the app itself, so this page only says where to find it.
const SPOT = isMac && isSafari ? 'Dock' : isPhone || isPad ? 'Home Screen' : isAndroid ? 'home screen' : 'desktop or apps list';
const placed = on => { try { if (on === undefined) return !!localStorage.getItem('placed'); on ? localStorage.setItem('placed', '1') : localStorage.removeItem('placed'); } catch { /* private window */ } return false; };
function Place({ step, onHere }) {
  return <section className="gate place" role="status" key={step}><Mark s={46} build />
    {step === 'how' ? <><h1>Add {NAME} to your {SPOT}</h1><How bare /></>
      : step === 'installing' ? <><h1>Installing {NAME}</h1><p>This takes a few seconds. Please keep this page open until it is done.</p><i className="wait" aria-hidden="true" /></>
        : <><h1>Now open {NAME} from your {SPOT}</h1><p>You can close this page. Add your photos in the app.</p><small>If you do not see {NAME} yet, give it a few more seconds.</small></>}
    {step !== 'installing' && <button className="plain" onClick={onHere}>{step === 'how' ? 'Just try it here' : 'Use it in the browser instead'}</button>}</section>;
}
function Copy() { const [ok, setOk] = useState(false); return <button className="big" onClick={async () => { try { await navigator.clipboard.writeText(location.href); setOk(true); } catch { prompt('Copy this link', location.href); } }}>{ok ? 'Copied. Paste it in your browser' : 'Copy the link'}</button>; }
function How({ onClose, bare }) {
  const last = `Close this page, open ${NAME} from your ${SPOT} and add your photos there.`;
  const steps = inApp ? ['Tap the three dots in the corner.', isAndroid ? 'Choose Open in Chrome, or Open in browser.' : 'Choose Open in Safari, or Open in external browser.']
    : isPhone || isPad ? isChromeIos ? ['Tap the Share button in the address bar.', 'Scroll down the list and tap Add to Home Screen.', 'Tap Add.', last]
      : isSafari ? [isNew && isPhone ? 'Tap the three dots next to the address, then tap Share.' : 'Tap the Share button, the square with an arrow pointing up.', 'Scroll down the list and tap Add to Home Screen. If the list is short, open the rest of it first.', isNew ? 'Leave Open as Web App on, then tap Add.' : 'Tap Add.', last]
        : ['Open this page in Safari.', 'Tap Share, then Add to Home Screen.', last]
      : isAndroid ? ['Tap the three dots at the top right of the browser.', 'Tap Add to Home screen or Install app.', 'Confirm with Install.', last]
        : isSafari ? ['In the menu bar at the top, choose File.', 'Choose Add to Dock, then Add.', last] : ['Look for the install button at the right end of the address bar.', 'Click Install.', last];
  const list = <ol className="steps">{steps.map(s => <li key={s}>{s}</li>)}</ol>; if (bare) return list;
  return <Dialog title={`Install ${NAME}`} onClose={onClose}>{list}{isMac && isSafari && <p>This needs macOS Sonoma or newer.</p>}{inApp && <Copy />}<div className="dialog-actions"><button className="btn primary" onClick={onClose}>Got it</button></div></Dialog>;
}
function Settings({ prefs, setPrefs, hidden, items, install, askInstall, bin, app, onHidden, dirs, noDirs, refresh }) {
  const [use, setUse] = useState(null), [ask, setAsk] = useState(false); useEffect(() => { room().then(setUse); }, [items.length]);
  return <section className="page-of setup"><h1>Settings</h1>
    <div className="box"><h3>Colour</h3><div className="lights">{Object.entries(GLOWS).map(([k, [t]]) => { const [a, b] = glowOf({ glow: k }); return <button key={k} aria-label={t} aria-pressed={prefs.glow === k} style={{ '--x': a, '--y': b }} onClick={() => setPrefs({ glow: k })} />; })}<label data-own aria-label="Your own colour"><input type="color" value={prefs.own || '#C99BFF'} onChange={e => setPrefs({ glow: 'own', own: e.target.value })} /><Icon n="plus" s={18} /></label></div></div>
    <div className="box list">
      {install && <button className="line" onClick={askInstall}><span>Install {NAME}<small>Opens like an app and works without internet</small></span><Icon n="right" /></button>}
      {hidden.size > 0 && <button className="line" onClick={onHidden}><span>Hidden photos<small>{num(hidden.size)} kept off the globe and stories</small></span><Icon n="right" /></button>}
      {dirs.length > 0 && <><button className="line" onClick={refresh}><span>Look for new photos<small>In {dirs.map(d => d.name).join(', ')}, also each time you open {NAME}</small></span><Icon n="right" /></button><button className="line" onClick={noDirs}><span>Stop looking in {dirs.length > 1 ? 'these folders' : 'this folder'}</span></button></>}
      <p className="line"><span>Space used<small>{use ? `${size(use.used)} for ${num(items.length)} photos and videos` : 'Counting'}</small></span></p>
      <button className="line quiet-red" onClick={() => setAsk(true)}>Take everything out of {NAME}</button></div>
    <div className="box"><h3>Good to know</h3><p>{NAME} works with copies, a little smaller than your originals. It is for looking back and making things, not a backup.{!app && isSafari ? ' Safari forgets them after a week without a visit, unless you install the app.' : ''}</p></div>
    <p className="tiny">Your photos stay on this {DEVICE}. There is no account and no server.</p>
    {ask && <Dialog title={`Take ${num(items.length)} out of ${NAME}?`} onClose={() => setAsk(false)}><p>{NAME}’s copies go away. Your originals stay where they are.</p><div className="dialog-actions"><button className="btn" onClick={() => setAsk(false)}>Keep them</button><button className="btn danger" onClick={() => { setAsk(false); bin(items.map(r => r[A.id])); }}>Take out</button></div></Dialog>}
  </section>;
}

addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.offer = e; window.onoffer?.(e); });
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {});
const root = createRoot(document.getElementById('root'));
Promise.all([openStore(), kv.get('prefs')]).then(([first, saved]) => root.render(<App first={first} saved={saved} />), () => root.render(<div className="phone web"><section className="gate"><Mark s={46} /><h1>{NAME} needs a normal window</h1><p>This browser does not let {NAME} keep photos. Leave private browsing and open this page again.</p></section></div>));
