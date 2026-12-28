// Original soundtracks, composed by these rules when a recap is made. Nothing is sampled, so there is nothing to license.
import { random } from './art.js';
export const TRACKS = { golden: { name: 'Golden', bpm: 96 }, rush: { name: 'Rush', bpm: 122 }, drift: { name: 'Drift', bpm: 80 }, none: { name: 'No music', bpm: 104 } };
const hz = n => 440 * 2 ** ((n - 69) / 12);
const SETS = { golden: { chords: [[53, 60, 64, 67], [52, 59, 62, 67], [50, 57, 60, 65], [55, 59, 65, 69]], scale: [72, 74, 76, 79, 81, 84] }, rush: { chords: [[57, 60, 64, 71], [53, 60, 64, 69], [48, 60, 64, 67], [55, 59, 62, 69]], scale: [76, 79, 81, 83, 84, 88] }, drift: { chords: [[50, 57, 64, 66], [47, 57, 62, 66], [55, 59, 62, 69], [57, 61, 64, 71]], scale: [74, 76, 78, 81, 83, 86] } };
// A phone needs long to work out a whole song. Eight bars are quick; they are made once, and the song is laid out of them.
const LOOP = 8, RING = 2.6, made = new Map();
export const loopTime = id => LOOP * 4 * 60 / TRACKS[id].bpm;
/** Has the bars of this track ready before anybody asks to hear them. */
export const warm = id => { if (!SETS[id]) return Promise.resolve(null); if (!made.has(id)) made.set(id, bars_(id, loopTime(id) + RING, 7).catch(e => { made.delete(id); throw e; })); return made.get(id); };
/** Lays the bars end to end. What still rings at the end of one round sounds on into the next. `parts`: left and right. */
export function lay(parts, rate, step, seconds) {
  const n = Math.ceil(seconds * rate), every = Math.round(step * rate), fade = Math.min(n, Math.round(1.6 * rate));
  return parts.map(d => { const o = new Float32Array(n); for (let at = 0; at < n; at += every) for (let i = 0, m = Math.min(d.length, n - at); i < m; i++) o[at + i] += d[i]; for (let i = 0; i < fade; i++) o[n - 1 - i] *= i / fade; return o; });
}
/** A stereo recording `seconds` long, or null for silence. */
export async function compose(id, seconds) {
  const b = await warm(id); if (!b) return null; const [l, r] = lay([b.getChannelData(0), b.getChannelData(1)], b.sampleRate, loopTime(id), seconds); let top = .01; for (const d of [l, r]) for (const v of d) if (v > top) top = v; else if (-v > top) top = -v; const k = Math.min(4, .84 / top); for (const d of [l, r]) for (let i = 0; i < d.length; i++) d[i] *= k; // every track equally loud
  const x = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: b.sampleRate }); x.copyToChannel(l, 0); x.copyToChannel(r, 1); return x;
}
async function bars_(id, seconds, seed) {
  const set = SETS[id]; if (!set) return null; const rate = 44100, a = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), R = random(seed), beat = 60 / TRACKS[id].bpm, bars = LOOP, out = a.createDynamicsCompressor(), master = a.createGain(); out.threshold.value = -16; out.ratio.value = 4; master.gain.value = .8; out.connect(master).connect(a.destination);
  const wet = a.createConvolver(), ir = a.createBuffer(2, rate * 2, rate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * (1 - i / d.length) ** 3.2; } wet.buffer = ir; const send = a.createGain(); send.gain.value = id === 'drift' ? .3 : .14; send.connect(wet).connect(out);
  const noise = a.createBuffer(1, rate, rate), nd = noise.getChannelData(0); for (let i = 0; i < rate; i++) nd[i] = R() * 2 - 1;
  const tone = (type, n, t, len, vol, cut, pan = 0, attack = .012) => { if (t >= seconds) return; const o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter(), p = a.createStereoPanner(); o.type = type; o.frequency.value = hz(n); o.detune.value = (R() - .5) * 9; f.type = 'lowpass'; f.frequency.value = cut; p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(f).connect(g).connect(p); p.connect(out); p.connect(send); o.start(t); o.stop(t + len + .02); };
  const hiss = (t, len, vol, type, freq) => { if (t >= seconds) return; const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(f).connect(g).connect(out); g.connect(send); s.start(t, R() * .5, len + .02); };
  const kick = (t, v) => { if (t >= seconds) return; const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + .13); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + .34); o.connect(g).connect(out); o.start(t); o.stop(t + .36); };
  const motif = Array.from({ length: 8 }, () => [Math.floor(R() * set.scale.length), R() > .34]), swing = id === 'golden' ? beat * .09 : 0;
  for (let b = 0; b < bars; b++) {
    const t0 = b * 4 * beat, ch = set.chords[b % 4];
    if (id === 'rush') { for (const h of [0, .75, 1.5, 2.5, 3.25]) ch.forEach((n, i) => tone('sawtooth', n, t0 + h * beat, beat * .5, .06, 1500 + b % 4 * 260, (i - 1.5) * .4)); for (let i = 0; i < 8; i++) tone('triangle', ch[0] - 12 - (ch[0] > 54 ? 12 : 0), t0 + (i * .5 + .25 * (i % 2)) * beat, beat * .4, .3, 420); }
    else { ch.forEach((n, i) => { tone('triangle', n, t0, beat * 4.3, id === 'drift' ? .12 : .1, 1300, (i - 1.5) * .45, id === 'drift' ? .5 : .02); tone('sine', n + 12, t0 + .01 * i, beat * 3.6, .035, 3000, (1.5 - i) * .5, id === 'drift' ? .8 : .03); }); tone('sine', ch[0] - 12, t0, beat * 2.6, .3, 400); if (id === 'golden') tone('sine', ch[0] - 12, t0 + 2.5 * beat, beat * 1.2, .24, 400); }
    motif.forEach(([n, play], i) => { if (play && b % 2 === (id === 'rush' ? 1 : i > 3 ? 1 : 0)) tone(id === 'rush' ? 'square' : 'sine', set.scale[(n + b) % set.scale.length], t0 + i * .5 * beat + (i % 2 ? swing : 0), beat * .95, id === 'rush' ? .035 : .085, 2600, i % 2 ? .35 : -.35); });
    if (id !== 'drift') for (let i = 0; i < 4; i++) { const t = t0 + i * beat; if (id === 'rush' || i % 2 === 0) kick(t, .8); if (id === 'golden' && i === 2) kick(t + beat * .5 + swing, .5); if (i % 2) { hiss(t, .16, .3, 'bandpass', 1900); hiss(t, .05, .2, 'highpass', 5000); } hiss(t + beat / 2 + swing, .05, .09, 'highpass', 8000); if (id === 'golden') hiss(t, .035, .06, 'highpass', 8500); }
    if (id === 'drift') hiss(t0 + 2 * beat, 1.6, .02, 'highpass', 5200);
  }
  return a.startRendering();
}

// ---- the person's own song ----
/** Finds the tempo, the first beat and the loudest stretch. `d`: one channel of sound. */
export function pulse(d, rate) {
  const hop = 512, fps = rate / hop, n = Math.floor(d.length / hop), loud = new Float32Array(n), up = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop, e = j + hop; j < e; j += 2) s += d[j] * d[j]; loud[i] = Math.sqrt(s / hop * 2); if (i) up[i] = Math.max(0, loud[i] - loud[i - 1]); }
  const wide = Math.min(n, Math.round(20 * fps)); let sum = 0, most = -1, from = 0; for (let i = 0; i < n; i++) { sum += loud[i]; if (i >= wide) sum -= loud[i - wide]; if (i >= wide - 1 && sum > most * 1.02) { most = sum; from = i - wide + 1; } }
  const a = Math.min(from, Math.max(0, n - Math.round(60 * fps))), b = Math.min(n, a + Math.round(60 * fps)), hits = bpm => { const step = 60 / bpm * fps; let top = 0, at = 0; for (let o = 0; o < step; o++) { let s = 0, c = 0; for (let x = a + o; x < b - 1; x += step, c++) { const i = Math.round(x); s += Math.max(up[i], up[i + 1], up[i - 1] || 0); } if (c && s / c > top) { top = s / c; at = a + o; } } return [top, at]; };
  let best = 0, bpm = 120; for (let v = 84; v < 168; v += .5) { const s = hits(v)[0] * Math.exp(-(Math.log2(v / 122) ** 2) * .9); if (s > best) { best = s; bpm = v; } } best = 0; const near = bpm; for (let v = near - .6; v <= near + .6; v += .05) { const s = hits(v)[0]; if (s > best) { best = s; bpm = v; } }
  const beat = 60 / bpm, first = hits(bpm)[1] / fps % beat, start = first + Math.round((from / fps - first) / beat) * beat; return { bpm, beat, first, start: Math.max(0, start) };
}
/** Opens a song file. */
export async function openSong(file) { const b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer()), p = pulse(b.getChannelData(0), b.sampleRate); return { ...p, buffer: b, long: b.duration, name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) }; }
/** `seconds` of the song from its chosen place; a short song starts over from there. */
export function cutSong(song, seconds) {
  const b = song.buffer, rate = b.sampleRate, n = Math.ceil(seconds * rate), from = Math.round(song.start * rate), some = Math.max(rate, b.length - from), loop = Math.max(1, Math.floor(some / rate / song.beat / 4)) * Math.round(song.beat * 4 * rate), x = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate }), fade = Math.min(n, Math.round(1.6 * rate));
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(Math.min(c, b.numberOfChannels - 1)), o = x.getChannelData(c), each = some >= n ? n : Math.min(loop, some); for (let i = 0; i < n; i++) o[i] = d[from + i % each] || 0; for (let i = 0; i < fade; i++) o[n - 1 - i] *= i / fade; } return x;
}
/** Songs that suit a recap. They belong to others, so they are only named here; Instagram may play them. */
export const IDEAS = { Bollywood: [['Ilahi', 'Yeh Jawaani Hai Deewani'], ['Love You Zindagi', 'Dear Zindagi'], ['Safarnama', 'Tamasha'], ['Khaabon Ke Parinday', 'Zindagi Na Milegi Dobara'], ['Kabira', 'Yeh Jawaani Hai Deewani'], ['Phir Se Ud Chala', 'Rockstar'], ['Kesariya', 'Brahmastra'], ['Gallan Goodiyaan', 'Dil Dhadakne Do'], ['Kar Har Maidaan Fateh', 'Sanju']], English: [['Unwritten', 'Natasha Bedingfield'], ['Dog Days Are Over', 'Florence + The Machine'], ['Best Day of My Life', 'American Authors'], ['On Top of the World', 'Imagine Dragons'], ['Viva La Vida', 'Coldplay'], ['Photograph', 'Ed Sheeran'], ['Sunflower', 'Post Malone, Swae Lee'], ['Memories', 'Maroon 5'], ['Good Days', 'SZA']] };
