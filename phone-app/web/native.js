import { useEffect, useRef, useState } from 'react';
import { iso, urls } from '../../src/ui/lib.jsx';
urls.thumb = id => `/thumb/${id}`; urls.view = id => `/view/${id}`; urls.tiny = id => `/tiny/${id}`;

// The other side is MainActivity.java: it answers `state`, carries out `act`, and calls news() when something changed.
const N = window.Native;
export const act = (what, arg = '') => N.act(what, String(arg));
const two = n => String(n).padStart(2, '0'), at = t => { const d = new Date(t); return `${iso(d)}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
export function useNative() {
  const [s, set] = useState(() => JSON.parse(N.state()));
  useEffect(() => { let on = true, t = 0; const read = () => { t = 0; if (on) { const n = N.state(); set(o => JSON.stringify(o) === n ? o : JSON.parse(n)); } }; window.news = () => { t ||= setTimeout(read, 60); }; const i = setInterval(read, 5000); read(); return () => { on = false; clearInterval(i); window.news = null; }; }, []);
  return s;
}
// Every photo on the phone, newest first, as rows like the laptop's; and which of them the laptop has confirmed.
export function usePhotos(s) {
  const [rows, setRows] = useState(null), [got, setGot] = useState(() => new Set()), [far, setFar] = useState([]), busy = useRef({});
  const load = async (what, use) => { const b = busy.current; if (b[what]) { b[what] = 2; return; } b[what] = 1; try { use(await (await fetch('/' + what)).text()); } catch { /* the next news tries again */ } const again = b[what] === 2; setTimeout(() => { b[what] = 0; if (again) load(what, use); }, 1500); };
  useEffect(() => { if (s.photos) load('list', t => setRows(JSON.parse(t).map(([id, taken, w, h, secs, name, size, mod, shot]) => Object.assign([id, at(taken), id[0] === 'v' ? 1 : 0, w || 3, h || 4, 0, secs, name, size, '#1C1C20', 1, null, null, null], { mod, shot: !!shot })).sort((a, b) => a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0))); }, [s.photos, s.mark]);
  useEffect(() => { if (s.photos) load('got', t => setGot(new Set(t.split('\n')))); }, [s.photos, s.laptops.map(l => l.hash + l.got).join()]);
  // This year's photos that are on the laptop. The last two numbers are the place; not all of them have a picture here.
  const year = s.laptops.map(l => l.year || '').join(); useEffect(() => { if (!year.replace(/,/g, '')) return setFar([]); load('far', t => setFar(JSON.parse(t).map(r => Object.assign([...r.slice(0, 11), null, null, null], { spot: r[11] != null && r[12] != null ? [r[0], r[11], r[12]] : null })))); }, [year]);
  return { rows, far, has: r => got.has(`${r[0]} ${r.mod}`) };
}
