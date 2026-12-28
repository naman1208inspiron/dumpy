import { useState } from 'react';
import { DAYS, Dialog, hour } from './lib.jsx';

// When a phone backs up and what it sends. Shown the same way on the laptop and on the phone.
const START = { mode: 'off', hours: 6, time: '21:00', day: 0, charging: false, what: 'all' };
const at = t => { const [h, m] = t.split(':'); return hour(new Date(2000, 0, 1, h, m)); };
// The same rules as in src/main/engine/schedule.js.
export const wants = (what, video, bytes) => video ? !what || what === 'all' || what === 'videos' || (what !== 'photos' && bytes >= 100e6) : what !== 'videos' && what !== 'big';
export const whatText = what => ({ 'photos-big': 'Photos, and videos over 100 MB', photos: 'Only photos', videos: 'Only videos', big: 'Only videos over 100 MB' })[what] || 'Photos and videos';
export function planText(plan, wifi = true) {
  if (!plan || plan.mode === 'off') return 'Only when you press Back up now';
  const t = plan.mode === 'new' ? wifi ? 'When there are new photos' : 'Each time it is plugged in' : plan.mode === 'hours' ? plan.hours === 1 ? 'Every hour' : `Every ${plan.hours} hours` : plan.mode === 'daily' ? `Every day around ${at(plan.time)}` : `Every ${DAYS[plan.day]} around ${at(plan.time)}`;
  return plan.charging && wifi ? `${t}, while charging` : t;
}

// First only the choice itself; its details appear once it is chosen.
export function WhenEditor({ plan, onChange, wifi, name }) {
  const p = { ...START, ...plan }, set = x => onChange({ ...p, ...x });
  const row = (mode, title, more) => <div className="plan-row" data-on={p.mode === mode || undefined}><label><input type="radio" name={name} checked={p.mode === mode} onChange={() => set({ mode })} /><span>{title}</span></label>{p.mode === mode && more && <div className="plan-more">{more}</div>}</div>;
  const time = <><span>around</span><input type="time" aria-label="Time" value={p.time} onChange={e => e.target.value && set({ time: e.target.value })} /></>;
  if (!wifi) return <div className="plan">{row('new', 'Each time I plug it in')}{row('off', 'Only when I press Back up now')}</div>;
  return <div className="plan">
    {row('new', <>When there are new photos <em>Recommended</em></>)}
    {row('hours', 'Every few hours', <><span>every</span><select aria-label="Hours between backups" value={p.hours} onChange={e => set({ hours: +e.target.value })}>{[1, 3, 6, 12].map(h => <option key={h} value={h}>{h === 1 ? '1 hour' : `${h} hours`}</option>)}</select></>)}
    {row('daily', 'Once a day', time)}
    {row('weekly', 'Once a week', <><span>on</span><select aria-label="Day" value={p.day} onChange={e => set({ day: +e.target.value })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>{time}</>)}
    {row('off', 'Only when I press Back up now')}
    {p.mode !== 'off' && <label className="toggle"><input type="checkbox" checked={!!p.charging} onChange={e => set({ charging: e.target.checked })} />Only while the phone is charging</label>}</div>;
}
export function WhatEditor({ plan, onChange, name }) {
  const what = plan?.what || 'all', photos = wants(what, false, 0), videos = wants(what, true, 0) ? 'all' : wants(what, true, 1e9) ? 'big' : 'none';
  const set = (p, v) => onChange({ ...plan, what: p ? { all: 'all', big: 'photos-big', none: 'photos' }[v] : v === 'big' ? 'big' : 'videos' });
  const row = (v, title, note) => <div className="plan-row" data-on={videos === v || undefined}><label><input type="radio" name={name + '-videos'} checked={videos === v} disabled={v === 'none' && !photos} onChange={() => set(photos, v)} /><span>{title}{note && <small>{note}</small>}</span></label></div>;
  return <div className="plan what"><h3>Photos</h3><label className="toggle"><input type="checkbox" checked={photos} disabled={photos && videos === 'none'} onChange={e => set(e.target.checked, videos)} />Back up photos</label>
    <h3>Videos</h3>{row('all', 'All videos')}{row('big', 'Only big ones', 'Over 100 MB each')}{row('none', 'No videos')}
    {what !== 'all' && <p className="hint">Anything left out stays only on the phone. It is never deleted there.</p>}</div>;
}
// Two short steps: when, then what.
export function BackupChoice({ plan, wifi, title, step: first = 0, onSave, onClose }) {
  const [p, setP] = useState({ ...START, ...plan }), [step, setStep] = useState(first), save = () => { onSave(p); onClose(); };
  return <Dialog title={step ? 'What should it copy?' : 'When should it back up?'} onClose={onClose}>{title && <p className="hint step-of">{title}, step {step + 1} of 2</p>}
    {step ? <WhatEditor plan={p} onChange={setP} name="what" /> : <WhenEditor plan={p} onChange={setP} wifi={wifi} name="when" />}
    {!step && wifi && p.mode !== 'off' && <p className="hint">Works when the phone and laptop are on the same Wi-Fi. If one is away, it runs when both are back.</p>}
    <div className="dialog-actions">{step ? <button className="btn" onClick={() => setStep(0)}>Back</button> : <button className="btn" onClick={onClose}>Cancel</button>}{step ? <button className="btn primary" onClick={save}>Save</button> : <button className="btn primary" onClick={() => setStep(1)}>Next</button>}</div></Dialog>;
}
