// A vlog: one day or one trip, photos and videos in order, each as long as it deserves and always changing on a beat.
import { random, clamp } from './art.js';
import { words, behind, whole, W, H } from './film.js';
export const PACES = { quick: { name: 'Quick', most: 6, bars: [[1, 1, 1, 1], [1, 1, 2], [2, 1, 1], [.5, .5, 1, 2], [1, .5, .5, 1, 1]] }, easy: { name: 'Easy', most: 8, bars: [[2, 2], [2, 1, 1], [1, 1, 2], [1, 2, 1]] }, slow: { name: 'Slow', most: 12, bars: [[4], [2, 2], [3, 1]] } };
/** How long to stay with each one, in beats. Photos follow a changing pattern of bars; a video stays longer the longer it is. */
export function cuts(list, { bpm, pace = 'easy', seed = 1 }) {
  const P = PACES[pace] || PACES.easy, beat = 60 / bpm, R = random(seed), out = []; let at = 0, bar = [], last = -1;
  const add = (p, beats, x = {}) => { out.push({ p, at, beats, video: false, ...x }); at += beats; };
  list.forEach((p, i) => {
    if (p.video) {
      // A video starts on every other beat, so the photo before it waits for that.
      const before = out.at(-1), off = at % 2; if (off && before && !before.video) { before.beats += 2 - off; at += 2 - off; } bar = [];
      const long = p.long || 4, want = Math.min(long - .1, 1.4 + 1.5 * Math.log2(1 + long)), room = Math.floor((long - .1) / beat); let beats = clamp(Math.round(want / beat / 2) * 2, 2, P.most); while (beats > 2 && beats > room) beats -= 2; if (!i) beats = Math.max(beats, Math.min(4, Math.max(2, room)));
      const secs = beats * beat; add(p, beats, { video: true, from: Math.max(0, (long - secs) * (long > 9 ? .33 : .3)), long }); return;
    }
    if (!i) { add(p, 4); return; }
    if (!bar.length) { let k = Math.floor(R() * P.bars.length); if (k === last) k = (k + 1) % P.bars.length; last = k; bar = [...P.bars[k]]; } add(p, bar.shift());
  });
  // The last one holds to the end of its bar, and a little longer.
  const z = out.at(-1), more = (4 - at % 4) % 4 + (z.video ? 0 : 2); z.beats += more; return out;
}
const DAY = 864e5, dayStart = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }, dayNo = (a, b) => Math.round((dayStart(b) - dayStart(a)) / DAY) + 1;
/** What to write on some of the shots: a new day, or a new time after a pause of an hour and a half. */
export function captions(shots) { const a = shots[0]?.p.t, many = dayNo(a, shots.at(-1).p.t) > 1; let was = null; return shots.map((s, i) => { const t = s.p.t, before = was; if (i && dayStart(t) !== dayStart(before)) { was = t; return { big: `Day ${dayNo(a, t)}`, small: new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) }; } if (i === 0) { was = t; return null; } if (!many && t - before > 90 * 6e4) { was = t; return { big: new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }), small: '' }; } return null; }); }
/** The days and trips worth a vlog, newest first: [{ from, to, days, n }]. A trip is up to ten days in a row with photos. */
export function outings(list, least = 5) {
  const days = new Map(); for (const p of list) { const d = dayStart(p.t); days.set(d, (days.get(d) || 0) + 1); } const full = [...days].filter(([, n]) => n >= least).sort((a, b) => a[0] - b[0]), runs = []; for (const [d, n] of full) { const r = runs.at(-1); if (r && dayNo(r.at(-1)[0], d) === 2) r.push([d, n]); else runs.push([[d, n]]); }
  return runs.flatMap(r => r.length <= 10 ? [r] : [...r].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => [x])).map(r => { const e = new Date(r.at(-1)[0]); return { from: r[0][0], to: new Date(e.getFullYear(), e.getMonth(), e.getDate() + 1).getTime(), days: r.length, n: r.reduce((s, x) => s + x[1], 0) }; }).sort((a, b) => b.from - a.from);
}
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
/** The same kind of film as a recap: a pure function of time. */
export function vlog(o) {
  const beat = 60 / o.bpm, photos = [...o.photos].sort((a, b) => a.t - b.t), shots = cuts(photos, o), says = o.captions === false ? [] : captions(shots), end = shots.at(-1).at + shots.at(-1).beats, dur = end * beat, starts = shots.map(s => s.at * beat);
  const which = t => { let a = 0, b = shots.length - 1; while (a < b) { const m = a + b + 1 >> 1; if (starts[m] <= t + 1e-6) a = m; else b = m - 1; } return a; }, spot = (s, e) => s.video ? Math.min(s.from + e, s.long - .08) : undefined;
  return { dur, beat: o.bpm, photos, shots, starts, which, spot, grade: 'none', dates: 'none',
    needs(t) { const i = which(t), s = shots[i], l = [{ p: s.p, px: H, at: spot(s, t - starts[i]), shot: i }]; if (shots[i + 1]) l.push({ p: shots[i + 1].p, px: H }); return l; },
    paint(g, t, pic) {
      const i = which(t), s = shots[i], e = t - starts[i], secs = s.beats * beat, img = pic(s.p, H, spot(s, e), i), still = pic(s.p, H), k = s.video ? 1 : 1 + .035 * (i % 2 ? 1 - e / secs : e / secs), hit = i ? .055 * Math.exp(-e * 11) : 0;
      behind(g, still || img); g.save(); g.translate(W / 2, H / 2); g.scale(k + hit, k + hit); g.translate(-W / 2, -H / 2); whole(g, img || still, 0, 0, W, H); g.restore();
      if (!i && o.title) { const show = Math.min(secs, 4 * beat), a = ease((e - .1) / .45) * (1 - ease((e - show + .35) / .35)); if (a > 0) { g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, W, H); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 30; words(g, o.title, W / 2, H / 2 + (1 - a) * 40, 210, 'Display', '#fff', W * .84); g.restore(); } }
      const c = says[i]; if (c) { const a = ease(e / .3) * (1 - ease((e - Math.max(secs, 1.6) + .3) / .3)); g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 26; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = '700 92px Display'; g.fillText(c.big, 72, H - (c.small ? 250 : 190)); if (c.small) { g.font = '500 44px Text'; g.fillText(c.small, 76, H - 184); } g.restore(); }
      if (t > dur - .5) { g.fillStyle = `rgba(0,0,0,${clamp((t - dur + .5) / .5, 0, 1)})`; g.fillRect(0, 0, W, H); }
    } };
}
