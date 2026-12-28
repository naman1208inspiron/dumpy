import { useEffect, useRef, useState } from 'react';
import { A } from './rows.js';
import { Icon, calm, thumb } from './lib.jsx';
import { name as NAME } from '../name.json';

const spread = (l, n) => l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(l.length * (i + .5) / n)]);
const picks = (list, year, n) => { const all = list.filter(r => r[A.at].startsWith(year) && !r[A.undated]), still = all.filter(r => !r[A.video]); return spread(still.length >= n ? still : all, n).reverse(); };

/** Two invitations a year, one at a time: the unrolled year first, and the rewind once the person comes back to Home.
    `ready` is true while Home is in front and nothing is open. What was answered is kept in the settings, by year. */
export function useInvite({ year, ready, home, prefs, setPrefs }) {
  const [kind, setKind] = useState(null), away = useRef(true);
  const next = !year ? null : prefs.asked1 !== year ? 'unrolled' : prefs.asked2 !== year ? 'rewind' : null;
  useEffect(() => { if (!home) away.current = true; }, [home]);
  useEffect(() => { if (!ready || !next || kind || !away.current) return; const t = setTimeout(() => { away.current = false; setKind(next); }, 1300); return () => clearTimeout(t); }, [ready, next, kind]);
  return [kind, yes => { setPrefs({ [kind === 'unrolled' ? 'asked1' : 'asked2']: year }); setKind(null); yes?.(); }];
}

export function Invite({ kind, year, list, onYes, onNo }) {
  const pics = useRef(null), go = useRef(); pics.current ||= picks(list, year, kind === 'unrolled' ? 7 : 8); useEffect(() => { go.current?.focus({ preventScroll: true }); const k = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onNo(); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, []);
  const roll = kind === 'unrolled', l = pics.current;
  return <div className={`invite i-${kind}`} role="dialog" aria-modal="true" aria-label={roll ? `${year}, unrolled` : `Your ${year} rewind`}>
    {roll ? <div className="i-film" aria-hidden="true"><div>{[...l, ...l].map((r, i) => <i key={i}><img src={thumb(r[A.id])} alt="" /></i>)}</div></div>
      : <div className="i-pile" aria-hidden="true">{l.map((r, i) => <i key={i} style={{ '--i': i, '--r': `${[-7, 5, -3, 8, -9, 3, -5, 2][i % 8]}deg`, '--x': `${[-13, 12, -4, 15, -9, 6, 10, 0][i % 8]}%`, '--y': `${[-7, 4, 9, -5, 6, -9, 3, 0][i % 8]}%` }}><img src={thumb(r[A.id])} alt="" /></i>)}</div>}
    <div className="i-say"><h1>{roll ? <><b>{year},</b> unrolled</> : `Your ${year} rewind`}</h1><p>{roll ? 'Your year on one strip of film: your days, your places and your numbers.' : 'A short video of your year, already cut to music. Change the photos, the style or the song whenever you like.'}</p>
      <div className="i-do"><button className="i-yes" ref={go} onClick={onYes}>{roll ? 'Unroll my year' : 'Play my rewind'}</button><button className="i-no" onClick={onNo}>Later</button></div></div>
  </div>;
}

// The status at the top of Home is news for a few seconds, and then makes room. It comes back when something changes.
let told = '';
export function useSettled(key, ms = 7000) {
  const [k, set] = useState(told); useEffect(() => { if (!key) { told = ''; set(''); return; } if (key === told) return; const t = setTimeout(() => { told = key; set(key); }, ms); return () => clearTimeout(t); }, [key]); return !!key && k === key;
}

/** The first thing anyone ever sees: the name, dumped out as a pile of prints. A tap or a key goes on at once. */
export function Hello({ line = 'Every photo you ever took.', onEnd }) {
  const [out, setOut] = useState(false), end = useRef(onEnd); end.current = onEnd;
  useEffect(() => { if (calm()) { end.current(); return; } const a = setTimeout(() => setOut(true), 3700), b = setTimeout(() => end.current(), 4400), skip = () => { setOut(true); setTimeout(() => end.current(), 500); }; addEventListener('keydown', skip, { once: true }); return () => { clearTimeout(a); clearTimeout(b); removeEventListener('keydown', skip); }; }, []);
  return <div className="hello" data-out={out || undefined} onPointerDown={() => { setOut(true); setTimeout(() => end.current(), 500); }}><h1 aria-label={NAME}>{[...NAME].map((c, i) => <i key={i} aria-hidden="true" style={{ '--i': i, '--r': `${[-8, 5, -4, 9, -6][i % 5]}deg`, '--from': `${[-70, 50, -30, 80, -55][i % 5]}deg`, '--y': `${[4, -5, 6, -3, 5][i % 5]}%` }}>{c}</i>)}</h1><p>{line}</p></div>;
}
