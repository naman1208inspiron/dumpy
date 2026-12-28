// A new song for every vlog. The cuts come first and the song is written around them: something always lands on a cut,
// photos that change quickly get a busy rhythm, and a video gets room. Everything is worked out here, nothing is sampled.
import { random } from './art.js';
export const RATE = 44100;
export const MOODS = {
  sunny: { name: 'Sunny', bpm: 104, voice: 'wood', chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], scale: [72, 74, 76, 79, 81, 84] },
  soft: { name: 'Soft', bpm: 84, voice: 'keys', chords: [[53, 57, 60, 64], [55, 59, 62, 64], [52, 55, 59, 62], [57, 60, 64, 67]], scale: [72, 74, 76, 79, 81, 83] },
  drive: { name: 'Night drive', bpm: 112, voice: 'synth', chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]], scale: [69, 72, 74, 76, 79, 81] },
  street: { name: 'Street', bpm: 92, voice: 'keys', chords: [[50, 53, 57, 60], [55, 58, 62, 65], [48, 51, 55, 58], [53, 57, 60, 63]], scale: [69, 70, 74, 77, 79, 82] },
  party: { name: 'Party', bpm: 124, voice: 'synth', chords: [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]], scale: [76, 79, 81, 83, 84, 88] },
};
/** The notes: [{ t, k, n, len, v, pan }], t and len in beats. `shots`: [{ at, beats, video }], in beats and in order. */
export function write({ mood, seed = 1, shots }) {
  const M = MOODS[mood] || MOODS.sunny, R = random(seed), up = Math.floor(R() * 7) - 3, turn = Math.floor(R() * 4), end = shots.at(-1).at + shots.at(-1).beats, out = [], put = (t, k, v, x = {}) => { if (t < end - 1e-6) out.push({ t, k, v, n: 0, len: 1, pan: 0, ...x }); };
  const chord = t => M.chords[(Math.floor(t / 4) + turn) % 4].map(n => n + up), tune = Array.from({ length: 8 }, () => [Math.floor(R() * M.scale.length), R()]), late = mood === 'street' ? .12 : 0;
  for (let t = 0; t < end; t += 4) { const c = chord(t), len = Math.min(4, end - t); c.forEach((n, i) => put(t, 'pad', .05, { n, len, pan: (i - 1.5) * .5 })); }
  shots.forEach((s, i) => {
    const c = chord(s.at), next = shots[i + 1], big = i === 0 || s.video || s.beats >= 3;
    // The cut itself: a low drum and the chord, louder where a longer shot begins.
    put(s.at, 'kick', big ? .95 : .7); put(s.at, 'bass', .34, { n: c[0] - 12 - (c[0] > 56 ? 12 : 0), len: Math.min(s.beats, 2) }); c.forEach((n, j) => put(s.at + j * .012, M.voice, big ? .15 : .1, { n: n + (mood === 'party' ? 0 : 12), len: Math.min(2, s.beats), pan: (j - 1.5) * .35 })); if (big) put(s.at, 'splash', i ? .1 : .14);
    if (s.beats < .75) put(s.at, 'clap', .3);
    // Inside the shot. A video keeps a light pulse and the tune; photos get drums between the cuts.
    for (let b = .5; b < s.beats - 1e-6; b += .5) { const t = s.at + b, whole = b % 1 === 0, off = whole ? 0 : late; put(t + off, 'hat', whole ? .1 : s.video ? .05 : .13, { pan: whole ? -.2 : .25 }); if (whole && b % 2 === 1) put(t, s.video ? 'snap' : 'clap', s.video ? .16 : .34); if (whole && b % 2 === 0) { put(t, 'kick', s.video ? .42 : .7); put(t, 'bass', .26, { n: chord(t)[0] - 12 - (chord(t)[0] > 56 ? 12 : 0), len: 1 }); } if (mood === 'party' && !whole) put(t, 'bass', .22, { n: chord(t)[0] - 12, len: .4 }); }
    if (s.video || s.beats >= 2) for (let b = .5; b < s.beats - 1e-6; b += .5) { const [n, p] = tune[(b * 2 + i) % 8]; if (p < (s.video ? .62 : .4)) put(s.at + b + (b % 1 ? late : 0), M.voice, .13, { n: M.scale[(n + Math.floor((s.at + b) / 4)) % M.scale.length] + up, len: 1, pan: b % 1 ? .4 : -.4 }); }
    // A long shot announces the cut that ends it.
    if (next && s.beats >= 4) { for (const x of [.75, .5, .25]) put(s.at + s.beats - x, 'clap', .12 + (.75 - x) * .3); put(s.at + s.beats - 1, 'rise', .07); }
  });
  return out.sort((a, b) => a.t - b.t);
}
const hz = n => 440 * 2 ** ((n - 69) / 12), T = Math.PI * 2;
/** One sound, worked out once and laid down as often as it is needed. */
function sound(k, n, secs, R) {
  const make = (len, f) => { const d = new Float32Array(Math.ceil(len * RATE)), m = d.length; for (let i = 0; i < m; i++) d[i] = f(i / RATE, i) * Math.min(1, (m - i) / 300); return d; }, w = hz(n) * T; let a = 0, b = 0;
  const airy = () => { const x = R() * 2 - 1, y = x - a; a = x; return y * .6; };
  if (k === 'kick') return make(.34, t => { b += (46 + 110 * Math.exp(-t * 34)) * T / RATE; return Math.sin(b) * Math.exp(-t * 9); });
  if (k === 'clap') return make(.2, t => airy() * (t < .024 ? .4 + .6 * (t % .008 < .003) : 1) * Math.exp(-t * 22) + Math.sin(t * 190 * T) * .25 * Math.exp(-t * 40));
  if (k === 'snap') return make(.09, t => airy() * Math.exp(-t * 60) + Math.sin(t * 1700 * T) * .3 * Math.exp(-t * 90));
  if (k === 'hat') return make(.06, t => airy() * Math.exp(-t * 80));
  if (k === 'splash') return make(1.3, t => airy() * Math.exp(-t * 3.6));
  if (k === 'rise') return make(secs, t => airy() * (t / secs) ** 2);
  if (k === 'bass') return make(secs + .05, t => (Math.sin(w * t) + .28 * Math.sin(2 * w * t)) * Math.min(1, t * 160) * Math.exp(-t * 1.7));
  if (k === 'pad') return make(secs + .5, t => (Math.sin(w * t * 1.002) + Math.sin(w * t * .998) + .3 * Math.sin(2 * w * t)) * Math.min(1, t * 3) * Math.min(1, (secs + .5 - t) * 2));
  if (k === 'wood') return make(.7, t => (Math.sin(w * t) + .45 * Math.sin(3.93 * w * t) * Math.exp(-t * 22)) * Math.min(1, t * 900) * Math.exp(-t * 6.5));
  if (k === 'keys') return make(1.6, t => (Math.sin(w * t + 1.1 * Math.sin(w * t) * Math.exp(-t * 5)) + .12 * Math.sin(7 * w * t) * Math.exp(-t * 16)) * Math.min(1, t * 400) * Math.exp(-t * 2.7));
  return make(1, t => { let s = 0; for (let h = 1; h < 8; h++) s += Math.sin(h * w * t + h) / h * Math.exp(-t * h * 2.4); return s * .8 * Math.min(1, t * 500) * Math.exp(-t * 2.6); });
}
/** Plays the notes into two channels. Quick on a phone, because laying down a known sound is only adding numbers. */
export function perform(notes, { bpm, seconds, seed = 1 }) {
  const n = Math.ceil(seconds * RATE), L = new Float32Array(n), Rr = new Float32Array(n), eL = new Float32Array(n), eR = new Float32Array(n), beat = 60 / bpm, R = random(seed + 99), known = new Map();
  for (const x of notes) {
    const secs = Math.round(x.len * beat * 100) / 100, key = [x.k, x.n, ['pad', 'bass', 'rise'].includes(x.k) ? secs : 0].join(); let d = known.get(key); if (!d) known.set(key, d = sound(x.k, x.n, secs, R));
    const at = Math.round(x.t * beat * RATE), m = Math.min(d.length, n - at), l = x.v * Math.sqrt(.5 - x.pan / 2) * 1.4, r = x.v * Math.sqrt(.5 + x.pan / 2) * 1.4, wet = ['wood', 'keys', 'synth', 'snap'].includes(x.k);
    for (let i = 0; i < m; i++) { L[at + i] += d[i] * l; Rr[at + i] += d[i] * r; } if (wet) for (let i = 0; i < m; i++) { eL[at + i] += d[i] * l; eR[at + i] += d[i] * r; }
  }
  // An echo three quarters of a beat behind that wanders from side to side.
  const back = Math.round(beat * .75 * RATE), tail = Math.min(n, Math.round(1.2 * RATE)); for (let i = back; i < n; i++) { eL[i] += eR[i - back] * .34; eR[i] += eL[i - back] * .34; L[i] += eR[i - back] * .3; Rr[i] += eL[i - back] * .3; }
  for (const o of [L, Rr]) { for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * 1.15) * .82; for (let i = 0; i < tail; i++) o[n - 1 - i] *= i / tail; } return [L, Rr];
}
/** Music, the sound of the videos and the voice together. Whoever talks is heard: everything else steps back, softly.
 *  music: [left, right] or null. clips: [{ at, d: [left, right] }]. takes: [{ at, d }]; a later take replaces what it covers. */
export function blend({ music, clips = [], takes = [], seconds }) {
  const n = Math.ceil(seconds * RATE), out = [new Float32Array(n), new Float32Array(n)], voice = new Float32Array(n), talks = new Uint8Array(n), plays = new Uint8Array(n), film = [new Float32Array(n), new Float32Array(n)];
  for (const { at, d } of takes) { const a = Math.round(at * RATE); let top = .05; for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); const k = Math.min(8, .85 / top); for (let i = Math.max(0, -a); i < d.length && a + i < n; i++) { voice[a + i] = d[i] * k * Math.min(1, i / 400, (d.length - i) / 400); talks[a + i] = 1; } }
  for (const { at, d } of clips) { const a = Math.round(at * RATE), m = d[0].length; for (let c = 0; c < 2; c++) for (let i = 0; i < m && a + i < n; i++) film[c][a + i] += (d[c] || d[0])[i] * Math.min(1, i / 1500, (m - i) / 1500); for (let i = 0; i < m && a + i < n; i++) plays[a + i] = 1; }
  let g = 1, f = 1; const slow = 1 / (.12 * RATE); for (let i = 0; i < n; i++) { g += ((talks[i] ? .2 : plays[i] ? .55 : 1) - g) * slow; f += ((talks[i] ? .15 : .9) - f) * slow; for (let c = 0; c < 2; c++) { const x = (music ? music[c][i] || 0 : 0) * g + film[c][i] * f + voice[i]; out[c][i] = Math.abs(x) < .8 ? x : Math.sign(x) * (.8 + .19 * Math.tanh((Math.abs(x) - .8) / .19)); } } return out;
}
