// Decides which photos are worth posting. Plain arithmetic on small copies, so it runs on any phone and sends nothing anywhere.

/** Measures one small picture (about 256 px). `d` is RGBA. */
export function features(d, w, h) {
  const n = w * h, L = new Float32Array(n); let sum = 0, sq = 0, dark = 0, bright = 0, white = 0, sat = 0, r = 0, g = 0, b = 0, rg = 0, yb = 0, rg2 = 0, yb2 = 0;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const R = d[j], G = d[j + 1], B = d[j + 2], l = L[i] = .299 * R + .587 * G + .114 * B, hi = Math.max(R, G, B), s = hi ? (hi - Math.min(R, G, B)) / hi : 0, a = R - G, c = (R + G) / 2 - B;
    sum += l; sq += l * l; sat += s; r += R; g += G; b += B; rg += a; yb += c; rg2 += a * a; yb2 += c * c; if (l < 12) dark++; if (l > 246) bright++; if (l > 185 && s < .16) white++;
  }
  const mean = sum / n, std = Math.sqrt(Math.max(0, sq / n - mean * mean));
  // Sharpest of 16 tiles: a crisp face in front of a soft background still counts as sharp.
  const T = 4, tv = new Float64Array(T * T), tm = new Float64Array(T * T), tn = new Uint32Array(T * T); let edges = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, e = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w], t = Math.floor(y * T / h) * T + Math.floor(x * T / w); tm[t] += e; tv[t] += e * e; tn[t]++; if (e > 60 || e < -60) edges++;
  }
  let sharp = 0; for (let t = 0; t < T * T; t++) if (tn[t]) sharp = Math.max(sharp, tv[t] / tn[t] - (tm[t] / tn[t]) ** 2);
  const v = (s2, s1) => Math.max(0, s2 / n - (s1 / n) ** 2), colour = Math.sqrt(v(rg2, rg) + v(yb2, yb)) + .3 * Math.hypot(rg / n, yb / n);
  // Fingerprint: is each patch brighter than the one to its right?
  const cell = new Float64Array(72), count = new Uint32Array(72); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = Math.floor(y * 8 / h) * 9 + Math.floor(x * 9 / w); cell[c] += L[y * w + x]; count[c]++; }
  const hash = [0, 0]; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const c = y * 9 + x; if (cell[c] / count[c] > cell[c + 1] / count[c + 1] + .5) hash[y >> 2] |= 1 << ((y & 3) * 8 + x); }
  return { mean, std, sharp, colour, hash, edges: edges / n, white: white / n, sat: sat / n, clipped: (dark + bright) / n, rgb: [r / n, g / n, b / n] };
}
const bits = x => { x -= x >>> 1 & 0x55555555; x = (x & 0x33333333) + (x >>> 2 & 0x33333333); return (x + (x >>> 4) & 0x0f0f0f0f) * 0x01010101 >>> 24; };
export const hamming = (a, b) => bits(a[0] ^ b[0]) + bits(a[1] ^ b[1]);

const camera = p => /DCIM\/(Camera|\d{3}|100)/i.test(p.path || ''), sent = p => /whatsapp|telegram|messenger|download|snapchat/i.test(p.path || '');
/** Why a photo should not be posted, or null when it is fine. */
export function reject(p, f) {
  const where = `${p.path || ''}/${p.name || ''}`, long = Math.max(p.w, p.h), short = Math.min(p.w, p.h);
  if (/screen[-_ ]?(shot|rec|cap)/i.test(where)) return 'screenshot';
  if (/\.png$/i.test(p.name || '') && !camera(p) && short && long / short > 1.7 && long / short < 2.5) return 'screenshot';
  if (long && long < 480) return 'tiny';
  if (f.white > .5 && f.sat < .14 && f.edges > .035) return 'document';
  if (f.mean < 20) return 'dark';
  if (f.sharp < 6 || f.std < 5) return 'blurry';
  return null;
}
/** Higher is better; typical photos land between 0.8 and 1.8. */
export function score(p, f) {
  let s = .55 * Math.min(1, Math.log1p(f.sharp) / 7.5) + .35 * (1 - Math.min(1, Math.abs(f.mean - 122) / 110)) + .25 * Math.min(1, f.std / 60) + .3 * Math.min(1, f.colour / 65) - .5 * Math.max(0, f.clipped - .12);
  if (p.faces) s += p.faces < 7 ? .32 : .12; if (camera(p)) s += .12; if (sent(p)) s -= .15; if (p.video) s -= .06; if (p.fav) s += .5; return s;
}
/** Splits measured photos (each with `f`) into good ones and ones left out, each with a reason. */
export function sift(list) {
  const left = [], ok = []; for (const p of list) { p.s = score(p, p.f); p.why = reject(p, p.f); (p.why ? left : ok).push(p); }
  const good = []; for (const p of ok.sort((a, b) => b.s - a.s)) {
    const twin = good.some(q => { const d = hamming(p.f.hash, q.f.hash); return d <= 3 || (d <= 12 && Math.abs(p.t - q.t) < 6e5); }); if (twin) { p.why = 'copy'; left.push(p); } else good.push(p);
  }
  return { good, left };
}
/** The best n, spread over the whole period and not all alike. The strongest comes first, the rest in the order they happened. */
export function choose(good, n) {
  if (!good.length) return []; const byTime = [...good].sort((a, b) => a.t - b.t), span = Math.max(1, byTime.at(-1).t - byTime[0].t), at = new Map(byTime.map((p, i) => [p, .65 * (p.t - byTime[0].t) / span + .35 * i / byTime.length]));
  // Photos less than two hours apart belong to one moment; each extra one from the same moment is worth less.
  const moment = new Map(), taken = new Map(); byTime.forEach((p, i) => moment.set(p, i && p.t - byTime[i - 1].t < 72e5 ? moment.get(byTime[i - 1]) : i));
  n = Math.min(n, good.length); const got = [], near = new Map(good.map(p => [p, 1])), same = new Map(good.map(p => [p, 0]));
  while (got.length < n) {
    let best = null, top = -Infinity; for (const p of near.keys()) { const v = p.s + .7 * Math.min(1, near.get(p) * n) - .3 * same.get(p) - .2 * (taken.get(moment.get(p)) || 0); if (v > top) { top = v; best = p; } }
    got.push(best); near.delete(best); taken.set(moment.get(best), (taken.get(moment.get(best)) || 0) + 1); for (const p of near.keys()) { near.set(p, Math.min(near.get(p), Math.abs(at.get(p) - at.get(best)))); const c = Math.hypot(...p.f.rgb.map((x, i) => x - best.f.rgb[i])); same.set(p, Math.max(same.get(p), 1 - Math.min(1, c / 70))); }
  }
  return [got[0], ...got.slice(1).sort((a, b) => a.t - b.t)];
}
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function ranges(now) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), dow = (now.getDay() + 6) % 7, at = (a, b, c) => new Date(a, b, c).getTime(), mon = d - dow, sat = dow >= 5 ? mon + 5 : mon - 2, end = at(y, m, d + 1);
  return [
    { key: 'week', label: 'This week', title: 'This week', from: at(y, m, mon), to: end },
    { key: 'weekend', label: dow >= 5 ? 'This weekend' : 'Last weekend', title: 'The weekend', from: at(y, m, sat), to: at(y, m, sat + 2) },
    { key: 'lastweek', label: 'Last week', title: 'Last week', from: at(y, m, mon - 7), to: at(y, m, mon) },
    { key: 'month', label: 'This month', title: MONTHS[m], from: at(y, m, 1), to: end },
    { key: 'lastmonth', label: 'Last month', title: MONTHS[(m + 11) % 12], from: at(y, m - 1, 1), to: at(y, m, 1) },
    { key: 'year', label: 'This year', title: String(y), from: at(y, 0, 1), to: end },
  ];
}
