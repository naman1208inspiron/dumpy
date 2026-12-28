// When a phone is due for its automatic backup. No timers and no phone here, only the rules, so they can be tested.
//   off     never by itself
//   new     whenever the phone has something new
//   hours   every `hours` hours
//   daily   at `time`
//   weekly  on `day` (0 = Sunday) at `time`
// `charging: true` waits until the phone is on its charger.
const MODES = ['off', 'new', 'hours', 'daily', 'weekly'], HOURS = [1, 3, 6, 12];

function clean(p) {
  const s = p && typeof p === 'object' ? p : {}, time = /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) ? s.time : '21:00';
  return { mode: MODES.includes(s.mode) ? s.mode : 'off', hours: HOURS.includes(s.hours) ? s.hours : 6, time, day: Number.isInteger(s.day) && s.day >= 0 && s.day <= 6 ? s.day : 0, charging: !!s.charging, since: Number(s.since) || 0 };
}
// The chosen moment `shift` days away from the day of `now`, in local time, so a clock change does not move it.
const slot = (now, time, shift) => { const [h, m] = time.split(':').map(Number), d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + shift, h, m).getTime(); };
function slots(p, now) {
  const step = p.mode === 'weekly' ? 7 : 1, to = p.mode === 'weekly' ? (p.day - new Date(now).getDay() + 7) % 7 : 0; let next = slot(now, p.time, to);
  if (next <= now) next = slot(now, p.time, to + step);
  let prev = slot(now, p.time, to); if (prev > now) prev = slot(now, p.time, to - step);
  return { prev, next };
}
// `last` is when the last complete backup began. A moment missed because the laptop or phone was away stays due
// until it has been made up for; several missed moments are made up for once.
function due(plan, { last = 0, now = Date.now(), charging = null, changed = true } = {}) {
  const p = clean(plan), done = Math.max(last || 0, 0);
  if (p.mode === 'off') return { due: false, next: null, late: false, waiting: null };
  let ready, next, late = false;
  if (p.mode === 'new') { ready = !!changed; next = null; }
  else if (p.mode === 'hours') { next = done ? done + p.hours * 36e5 : now; ready = now >= next || done > now + 6e4; } // a clock set back must not stop backups
  else { const s = slots(p, now); ready = Math.max(done > now + 6e4 ? 0 : done, p.since) < s.prev; late = ready && now - s.prev > 15 * 6e4; next = ready ? s.prev : s.next; }
  const waiting = ready && p.charging && charging === false ? 'charger' : null;
  return { due: ready && !waiting, next, late, waiting };
}
module.exports = { due, clean, MODES, HOURS };
