// A small QR code (version 1, level Q) that connects a phone: the laptop draws it, the phone app reads it with its
// camera. Written here so that neither side needs a library or the internet.
const N = 21, DATA = 13, ECC = 13, ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', HEAD = 'DUMPY:';
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0, inv = a => EXP[255 - LOG[a]];
const GEN = (() => { let g = [1]; for (let i = 0; i < ECC; i++) { const n = Array(g.length + 1).fill(0); g.forEach((c, j) => { n[j] ^= c; n[j + 1] ^= mul(c, EXP[i]); }); g = n; } return g; })();
const MASK = [(r, c) => (r + c) % 2, r => r % 2, (_r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
const formatOf = m => { const d = 3 << 3 | m; let r = d << 10; for (let i = 14; i >= 10; i--) if (r >> i & 1) r ^= 0x537 << (i - 10); return (d << 10 | r) ^ 0x5412; }; // level Q
// Where the 15 format bits sit, first bit first, in both of their copies.
const F1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]], F2 = Array.from({ length: 15 }, (_, i) => i < 7 ? [20 - i, 8] : [8, 6 + i]);
const fixed = (r, c) => (r < 9 && (c < 9 || c > 12)) || (r > 12 && c < 9) || r === 6 || c === 6;
const eye = (r, c) => { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); return d === 3 || d < 2 ? 1 : 0; }, pattern = (r, c) => r < 8 && c < 8 ? (r < 7 && c < 7 ? eye(r, c) : 0) : r < 8 && c > 12 ? (r < 7 && c > 13 ? eye(r, c - 14) : 0) : r > 12 && c < 8 ? (r > 13 && c < 7 ? eye(r - 14, c) : 0) : r === 6 || c === 6 ? 1 - (r + c) % 2 : r === 13 && c === 8 ? 1 : null;
const ORDER = (() => { const o = []; let up = true; for (let c = 20; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < N; i++) for (const x of [c, c - 1]) { const r = up ? 20 - i : i; if (!fixed(r, x)) o.push([r, x]); } up = !up; } return o; })();

export function newCode() { const b = crypto.getRandomValues(new Uint8Array(64)); let s = ''; for (const x of b) if (s.length < 8 && x < 248) s += LETTERS[x % 31]; return s; }
/** The squares of the picture, row by row: 1 is dark. */
export function draw(code) {
  const s = HEAD + code; let bits = '0010' + s.length.toString(2).padStart(9, '0'); for (let i = 0; i < s.length; i += 2) bits += i + 1 < s.length ? (ALPHA.indexOf(s[i]) * 45 + ALPHA.indexOf(s[i + 1])).toString(2).padStart(11, '0') : ALPHA.indexOf(s[i]).toString(2).padStart(6, '0');
  bits = bits.padEnd(Math.min(DATA * 8, bits.length + 4), '0'); bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0'); const w = bits.match(/.{8}/g).map(x => parseInt(x, 2)); for (let p = 0xEC; w.length < DATA; p ^= 0xFD) w.push(p);
  const e = [...w, ...Array(ECC).fill(0)]; for (let i = 0; i < DATA; i++) { const k = e[i]; if (k) GEN.forEach((g, j) => { e[i + j] ^= mul(g, k); }); } const all = [...w, ...e.slice(DATA)];
  let best = null, low = 1e9;
  for (let m = 0; m < 8; m++) {
    const q = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => pattern(r, c) ?? 0)); ORDER.forEach(([r, c], i) => { q[r][c] = (all[i >> 3] >> (7 - i % 8) & 1) ^ (MASK[m](r, c) === 0 ? 1 : 0); }); const f = formatOf(m); for (let i = 0; i < 15; i++) for (const [r, c] of [F1[i], F2[i]]) q[r][c] = f >> (14 - i) & 1;
    let bad = 0; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { if (c > 3 && q[r][c] === q[r][c - 1] && q[r][c] === q[r][c - 2] && q[r][c] === q[r][c - 3] && q[r][c] === q[r][c - 4]) bad++; if (r > 3 && q[r][c] === q[r - 1][c] && q[r][c] === q[r - 2][c] && q[r][c] === q[r - 3][c] && q[r][c] === q[r - 4][c]) bad++; if (r && c && q[r][c] === q[r - 1][c] && q[r][c] === q[r][c - 1] && q[r][c] === q[r - 1][c - 1]) bad += 3; }
    if (bad < low) { low = bad; best = q; }
  }
  return best;
}

// ---- reading ----
function repair(m) {
  const syn = Array.from({ length: ECC }, (_, i) => m.reduce((s, x) => mul(s, EXP[i]) ^ x, 0)); if (!syn.some(Boolean)) return m;
  let C = [1], B = [1], L = 0, k = 1, b = 1;
  for (let n = 0; n < ECC; n++) { let d = syn[n]; for (let i = 1; i <= L; i++) d ^= mul(C[i] || 0, syn[n - i]); if (!d) { k++; continue; } const T = C.slice(), f = mul(d, inv(b)); B.forEach((x, i) => { C[i + k] = (C[i + k] || 0) ^ mul(f, x); }); C = Array.from(C, x => x || 0); if (2 * L <= n) { L = n + 1 - L; B = T; b = d; k = 1; } else k++; }
  if (L > ECC >> 1) return null; const at = []; for (let i = 0; i < m.length; i++) { const x = EXP[(255 - i) % 255]; let v = 0; for (let j = L; j >= 0; j--) v = mul(v, x) ^ (C[j] || 0); if (!v) at.push(i); } if (at.length !== L) return null;
  const om = Array.from({ length: L }, (_, i) => { let v = 0; for (let j = 0; j <= i; j++) v ^= mul(syn[i - j], C[j] || 0); return v; }), out = m.slice();
  for (const i of at) { const x = EXP[(255 - i) % 255]; let n = 0, d = 0; for (let j = L - 1; j >= 0; j--) n = mul(n, x) ^ om[j]; for (let j = 1; j <= L; j += 2) { let p = 1; for (let t = 1; t < j; t++) p = mul(p, x); d ^= mul(C[j] || 0, p); } if (!d) return null; out[m.length - 1 - i] ^= mul(EXP[i], mul(n, inv(d))); }
  return Array.from({ length: ECC }, (_, i) => out.reduce((s, x) => mul(s, EXP[i]) ^ x, 0)).some(Boolean) ? null : out;
}
function words(q) {
  let mask = 0, low = 99; for (let m = 0; m < 8; m++) { const f = formatOf(m); for (const F of [F1, F2]) { let d = 0; F.forEach(([r, c], i) => { if (q(r, c) !== (f >> (14 - i) & 1)) d++; }); if (d < low) { low = d; mask = m; } } } if (low > 4) return null;
  const w = Array(26).fill(0); ORDER.forEach(([r, c], i) => { if (q(r, c) ^ (MASK[mask](r, c) === 0 ? 1 : 0)) w[i >> 3] |= 128 >> i % 8; }); const ok = repair(w); if (!ok) return null;
  const bits = ok.slice(0, DATA).map(x => x.toString(2).padStart(8, '0')).join(''); if (bits.slice(0, 4) !== '0010') return null; const n = parseInt(bits.slice(4, 13), 2); if (n !== HEAD.length + 8) return null; let s = ''; for (let i = 0; i < n; i += 2) { const v = parseInt(bits.slice(13 + i / 2 * 11, 24 + i / 2 * 11), 2); if (v >= 2025) return null; s += ALPHA[Math.floor(v / 45)] + ALPHA[v % 45]; }
  return s.startsWith(HEAD) && [...s.slice(HEAD.length)].every(c => LETTERS.includes(c)) ? s.slice(HEAD.length) : null;
}
// Dark or light, compared with the surroundings, so that a shadow or a glare on the screen does not matter.
function split(g, w, h, how) {
  const out = new Uint8Array(w * h); if (how) { let s = 0; for (const v of g) s += v; const m = s / g.length; for (let i = 0; i < g.length; i++) out[i] = g[i] < m ? 1 : 0; return out; }
  const sum = new Float64Array((w + 1) * (h + 1)), R = Math.max(8, Math.round(Math.min(w, h) / 9)); for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y++) { const a = Math.max(0, y - R), b = Math.min(h, y + R); for (let x = 0; x < w; x++) { const c = Math.max(0, x - R), d = Math.min(w, x + R), m = (sum[b * (w + 1) + d] - sum[a * (w + 1) + d] - sum[b * (w + 1) + c] + sum[a * (w + 1) + c]) / ((b - a) * (d - c)); out[y * w + x] = g[y * w + x] < m * .93 ? 1 : 0; } } return out;
}
const ratio = r => { const n = r[0] + r[1] + r[2] + r[3] + r[4], m = n / 7; return n >= 9 && Math.abs(r[0] - m) < m * .7 && Math.abs(r[1] - m) < m * .7 && Math.abs(r[2] - 3 * m) < m * 1.6 && Math.abs(r[3] - m) < m * .7 && Math.abs(r[4] - m) < m * .7; };
function across(b, w, h, x, y, dx, dy, max) { // the five runs through a point, and where their middle is
  const at = k => { const X = Math.round(x + dx * k), Y = Math.round(y + dy * k); return X < 0 || Y < 0 || X >= w || Y >= h ? -1 : b[Y * w + X]; }; if (at(0) !== 1) return null; const r = [0, 0, 0, 0, 0]; let i = 0, j = 1;
  while (at(-i) === 1) { r[2]++; i++; } const a = i; while (at(-i) === 0 && r[1] < max) { r[1]++; i++; } while (at(-i) === 1 && r[0] < max) { r[0]++; i++; } while (at(j) === 1) { r[2]++; j++; } const c = j; while (at(j) === 0 && r[3] < max) { r[3]++; j++; } while (at(j) === 1 && r[4] < max) { r[4]++; j++; }
  return ratio(r) ? { mid: (c - a) / 2, size: (i + j - 1) / 7 } : null;
}
function eyes(b, w, h) {
  const found = [];
  for (let y = 1; y < h; y += 2) {
    let r = [0, 0, 0, 0, 0], v = 0, s = 0; for (let x = 0; x <= w; x++) { const n = x < w ? b[y * w + x] : 1 - v; if (n === v) { s++; continue; } r = [r[1], r[2], r[3], r[4], s]; s = 1; const was = v; v = n; if (was !== 1 || !ratio(r)) continue;
      let cx = x - r[4] - r[3] - r[2] / 2, cy = y; const max = r[2] * 2, u = across(b, w, h, cx, cy, 0, 1, max); if (!u) continue; cy += u.mid; const z = across(b, w, h, cx, cy, 1, 0, max); if (!z) continue; cx += z.mid; if (!across(b, w, h, cx, cy, .7071, .7071, max) && !across(b, w, h, cx, cy, .7071, -.7071, max)) continue;
      const size = (u.size + z.size) / 2, f = found.find(e => Math.hypot(e.x - cx, e.y - cy) < size * 2.5); if (f) { f.x = (f.x * f.n + cx) / (f.n + 1); f.y = (f.y * f.n + cy) / (f.n + 1); f.size = (f.size * f.n + size) / (f.n + 1); f.n++; } else found.push({ x: cx, y: cy, size, n: 1 }); }
  }
  return found.sort((a, c) => c.n - a.n).slice(0, 9);
}
/** Reads the code out of a grey picture (one byte per pixel). Returns its eight letters, or null. */
export function read(g, w, h) {
  for (const how of [0, 1]) {
    const b = split(g, w, h, how), e = eyes(b, w, h);
    for (const a of e) for (const p of e) for (const q of e) {
      if (a === p || a === q || p === q) continue; const ux = p.x - a.x, uy = p.y - a.y, vx = q.x - a.x, vy = q.y - a.y, u = Math.hypot(ux, uy), v = Math.hypot(vx, vy); if (ux * vy - uy * vx <= 0 || u / v > 1.6 || v / u > 1.6 || Math.abs(ux * vx + uy * vy) > u * v * .45) continue;
      const m = (u + v) / 28, k = (a.size + p.size + q.size) / 3; if (k / m > 1.7 || m / k > 1.7) continue;
      // Three corners are known. How the fourth one leans depends on the angle the phone is held at, so a few are tried.
      for (const t of LEAN) for (const s of LEAN) {
        const X = p.x + q.x - a.x + (ux * t + vx * s) / 14, Y = p.y + q.y - a.y + (uy * t + vy * s) / 14, sx = a.x - p.x + X - q.x, sy = a.y - p.y + Y - q.y, dx1 = p.x - X, dy1 = p.y - Y, dx2 = q.x - X, dy2 = q.y - Y, D = dx1 * dy2 - dx2 * dy1, G = (sx * dy2 - dx2 * sy) / D, H = (dx1 * sy - sx * dy1) / D, A = p.x - a.x + G * p.x, B = q.x - a.x + H * q.x, E = p.y - a.y + G * p.y, F = q.y - a.y + H * q.y;
        const at = (r, c) => { const i = (c - 3) / 14, j = (r - 3) / 14, z = G * i + H * j + 1, x = Math.round((A * i + B * j + a.x) / z), y = Math.round((E * i + F * j + a.y) / z); return x < 0 || y < 0 || x >= w || y >= h ? 0 : b[y * w + x]; };
        let off = 0; for (let i = 8; i < 13; i++) { if (at(6, i) !== 1 - i % 2) off++; if (at(i, 6) !== 1 - i % 2) off++; } if (off > 2) continue; const code = words(at); if (code) return code;
      }
    }
  }
  return null;
}
const LEAN = [0, .7, -.7, 1.4, -1.4, 2.2, -2.2, 3.2, -3.2];
