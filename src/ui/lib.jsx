import { name as NAME } from '../name.json';
import { useEffect, useId, useRef, useState } from 'react';
const MESSAGES = { SNAP_GONE: 'The ZIP files are no longer where they were. Choose them again.', DEVICE_GONE: 'The phone was disconnected. Connect it again, unlock it, and try again.', WRONG_CODE: 'That code is not right. Check the one on the phone; it changes after five wrong tries.', NO_CODE: `The phone is not showing a code. Open ${NAME} on it and choose Connect another laptop.`, NO_WIFI_PHONE: `No phone found. Open ${NAME} on the phone, check that both are on the same Wi-Fi, or type the address shown on the phone.`, MANY_PHONES: 'More than one phone is waiting. Type the address shown on yours.', NOT_THIS_PHONE: 'Something other than your phone answered. Check the Wi-Fi network and connect again.', UNPAIRED: 'The phone no longer knows this laptop. Connect it over Wi-Fi again.', NO_SPACE: 'This drive does not have enough free space for these files.', BUSY: 'Another task is still running. Wait for it to finish or stop it first.' };
export const explain = m => MESSAGES[m] || m;
export async function call(name, ...args) { const r = await window.vault.call(name, ...args); if (r.error) throw new Error(explain(r.error)); return r.value; }
export function useEvent(fn) { const f = useRef(fn); f.current = fn; useEffect(() => window.vault.on(m => f.current(m)), []); }

// Window buttons turn light while something dark sits under them.
let dark = 0;
export function useDarkChrome() { useEffect(() => { if (!window.vault) return; if (!dark++) call('chrome', true); return () => { if (!--dark) call('chrome', false); }; }, []); }

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const parts = s => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)];
export const dayLabel = s => { const [y, m, d] = parts(s); return `${WEEK[new Date(y, m - 1, d).getDay()]}, ${d} ${MONTHS[m - 1]} ${y}`; };
// A day as text, or only the month or year when no more is known (rough: 1 month, 2 year).
export const dateLabel = (s, rough) => rough === 2 ? `Some time in ${s.slice(0, 4)}` : rough === 1 ? `Some time in ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : dayLabel(s);
export const shortDay = s => { const [y, m, d] = parts(s); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const monthsAgo = n => { const d = new Date(), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
export const size = b => { if (b < 1e6) return `${Math.max(b ? 1 : 0, Math.round(b / 1e3))} KB`; if (b < 1e9) return `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`; return `${(b / 1e9).toFixed(b < 1e11 ? 1 : 0)} GB`; };
export const num = n => n.toLocaleString();
export const files = n => `${num(n)} ${n === 1 ? 'file' : 'files'}`;
export const clock = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(s % 60).padStart(2, '0'); };
export const eta = s => s == null ? 'Working out time left' : s < 60 ? 'Less than a minute left' : s < 3600 ? `About ${Math.round(s / 60)} min left` : `About ${Math.floor(s / 3600)} hr ${Math.round(s % 3600 / 60 / 5) * 5 % 60} min left`;
const startOf = t => new Date(t).setHours(0, 0, 0, 0);
export const hour = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const daysAgo = t => Math.round((startOf(Date.now()) - startOf(t)) / 864e5);
export const when = t => { const n = daysAgo(t); return n <= 0 ? `today at ${hour(t)}` : n === 1 ? `yesterday at ${hour(t)}` : n < 7 ? `on ${WEEK[new Date(t).getDay()]}` : `on ${shortDay(iso(new Date(t)))}`; };
export const DAYS = WEEK;
// Where pictures come from. The phone app puts its own addresses here.
export const urls = { thumb: id => `vault://thumb/${id}`, view: id => `vault://view/${id}` };
export const thumb = id => urls.thumb(id), view = id => urls.view(id);
export const calm = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

const P = {
  create: 'M4 7.500h11.500V20H4zM8.500 4H20v11.500M8.200 10.900v5.700l4.600-2.850z',
  clean: 'M4 20h16M6 16l8.5-8.5 4 4L13 17H7zM12 10l4 4M14.5 7.5 17 5l4 4-2.5 2.5', phone: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2', backup: 'M12 3v11M7.5 10 12 14.5 16.5 10M4 16v3.5h16V16',
  undated: 'M4 6h16v14H4zM4 10h16M8 3.500V7M16 3.500V7M10 17l4-4M10 13l4 4', photos: 'M3.5 5h17v14h-17zM3.5 16l5-5 4 4 2.5-2.5 5.5 5.5M15.5 9.2h.01', heart: 'M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z', album: 'M6 7h14v13H6zM4 17V4h13', today: 'M4 6h16v14H4zM4 10h16M8 3.5V7M16 3.5V7M12 13v4M10 15h4',
  trash: 'M4.5 7h15M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', close: 'M5.5 5.5l13 13M18.5 5.5l-13 13', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', check: 'M5 12.5l4.5 4.5L19 7.5', play: 'M8 5v14l11-7z', sound: 'M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', mute: 'M4 9.500v5h3.500L12 18.500V5.500L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.500 12h17M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', pause: 'M8 5v14M16 5v14',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13zM12 14.5v2.5', nocloud: 'M4 4l16 16M8 8.5A5 5 0 0 0 6.5 18H16M10.5 6.3A6 6 0 0 1 17.6 11a3.6 3.6 0 0 1 2.4 5.6', scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16',
  wifi: 'M3 9.5a13 13 0 0 1 18 0M6.2 13a8.4 8.4 0 0 1 11.6 0M9.4 16.4a3.8 3.8 0 0 1 5.2 0M12 19.6h.01', minimise: 'M5 14h14v5H5zM12 4v6M9 7.5l3 3 3-3', expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.3a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4z',
  eyeoff: 'M4 4l16 16M9.900 5.700A9 9 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.700 3.400M6.300 7.500A16 16 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 4.500-1.200M10.100 10.100a2.700 2.700 0 0 0 3.800 3.800', chat: 'M4 20l1.300-4.200A8.300 8.300 0 1 1 8.400 18.800zM8.500 10.500h7M8.500 13.500h4.500', plane: 'M20.500 4 3.500 11l5.500 2.200M20.500 4 17.500 19.500 9 13.200M20.500 4 9 13.200V19l3-3.600', share: 'M12 15V4M8 7.500 12 3.500 16 7.500M6 11H5v9h14v-9h-1', reel: 'M4 5h16v14H4zM4 9h16M4 15h16M8 5v4M12 5v4M16 5v4M8 15v4M12 15v4M16 15v4',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20', info: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 11v5.5M12 7.8h.01', folder: 'M3.5 6h6l2 2.5h9V19h-17z', restore: 'M4 5v5h5M4.6 10A8 8 0 1 1 4 13', shuffle: 'M4 7h3l9 10h4M4 17h3l2.5-2.8M13 9.2 16 7h4M18 4.5 20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5', plus: 'M12 5v14M5 12h14', roller: 'M5 5h14v14H5zM5 9.5h14M5 14.5h14', chevron: 'M6 9.5l6 6 6-6', alert: 'M12 4 21 19.5H3zM12 10v4.5M12 17h.01', live: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16z',
};
export const Icon = ({ n, s = 20, fill }) => <svg width={s} height={s} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;

// The globe rests while a dialog lies over it, so that the dialog answers at once.
let over = 0; const covered = n => { over += n; dispatchEvent(new CustomEvent('covered', { detail: over > 0 })); };
export function Dialog({ title, children, onClose, wide }) {
  const ref = useRef(), id = useId();
  useEffect(() => { const d = ref.current; d.showModal(); d.querySelector('[data-focus]')?.focus(); covered(1); return () => { d.close(); covered(-1); }; }, []);
  return <dialog ref={ref} className={wide ? 'dialog wide' : 'dialog'} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose?.(); }} onKeyDown={e => e.stopPropagation()}><h2 id={id}>{title}</h2>{children}{onClose && <button type="button" className="ib shut" aria-label="Close" title="Close" onClick={onClose}><Icon n="close" s={20} /></button>}</dialog>;
}
export function Segments({ value, options, onChange, label }) {
  return <div className="segments" role="radiogroup" aria-label={label}>{options.map(([v, t]) => <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
}
export function Progress({ value }) { return <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin="0" aria-valuemax="100"><i style={{ transform: `scaleX(${Math.min(1, value || 0)})` }} /></div>; }
// Counts up to a number once it changes, so a result feels earned instead of just appearing.
export function Count({ to, show = num, ms = 700 }) {
  const [v, set] = useState(calm() ? to : 0), was = useRef(calm() ? to : 0);
  useEffect(() => { if (calm()) { was.current = to; set(to); return; } const from = was.current, t0 = performance.now(); let id; const step = t => { const k = Math.min(1, (t - t0) / ms), x = from + (to - from) * (1 - (1 - k) ** 3); was.current = x; set(x); if (k < 1) id = requestAnimationFrame(step); }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id); }, [to]);
  return <>{show(Math.round(v))}</>;
}
export function useSize() {
  const ref = useRef(), [s, set] = useState({ w: 0, h: 0 });
  useEffect(() => { const o = new ResizeObserver(([e]) => set({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) })); o.observe(ref.current); return () => o.disconnect(); }, []);
  return [ref, s];
}

/** What a new person should know before handing over their photos. */
export const Private = ({ lines }) => <ul className="private">{lines.map(([i, t, x]) => <li key={t}><Icon n={i} s={22} /><span><b>{t}</b>{x}</span></li>)}</ul>;
