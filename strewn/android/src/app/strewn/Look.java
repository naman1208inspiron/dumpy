package app.strewn;

/** Measures one small picture, exactly as features() in web/js/pick.js does. A test compares the two. */
public final class Look {
    private Look() { }
    /** `d` holds ARGB pixels. Answers mean, std, sharp, colour, two halves of the fingerprint, edges, white, sat, clipped, and the average red, green and blue. */
    public static String of(int[] d, int w, int h) {
        int n = w * h, dark = 0, bright = 0, white = 0; float[] l = new float[n]; double sum = 0, sq = 0, sat = 0, r = 0, g = 0, b = 0, rg = 0, yb = 0, rg2 = 0, yb2 = 0;
        for (int i = 0; i < n; i++) {
            int R = d[i] >> 16 & 255, G = d[i] >> 8 & 255, B = d[i] & 255, hi = Math.max(R, Math.max(G, B)); float x = l[i] = (float) (.299 * R + .587 * G + .114 * B); double s = hi > 0 ? (hi - Math.min(R, Math.min(G, B))) / (double) hi : 0, a = R - G, c = (R + G) / 2.0 - B;
            sum += x; sq += (double) x * x; sat += s; r += R; g += G; b += B; rg += a; yb += c; rg2 += a * a; yb2 += c * c; if (x < 12) dark++; if (x > 246) bright++; if (x > 185 && s < .16) white++;
        }
        double mean = sum / n, std = Math.sqrt(Math.max(0, sq / n - mean * mean)); double[] tv = new double[16], tm = new double[16]; int[] tn = new int[16]; int edges = 0;
        for (int y = 1; y < h - 1; y++) for (int x = 1; x < w - 1; x++) { int i = y * w + x, t = y * 4 / h * 4 + x * 4 / w; double e = 4.0 * l[i] - l[i - 1] - l[i + 1] - l[i - w] - l[i + w]; tm[t] += e; tv[t] += e * e; tn[t]++; if (e > 60 || e < -60) edges++; }
        double sharp = 0; for (int t = 0; t < 16; t++) if (tn[t] > 0) { double m = tm[t] / tn[t]; sharp = Math.max(sharp, tv[t] / tn[t] - m * m); }
        double colour = Math.sqrt(Math.max(0, rg2 / n - rg / n * (rg / n)) + Math.max(0, yb2 / n - yb / n * (yb / n))) + .3 * Math.hypot(rg / n, yb / n);
        double[] cell = new double[72]; int[] count = new int[72]; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int c = y * 8 / h * 9 + x * 9 / w; cell[c] += l[y * w + x]; count[c]++; }
        int[] hash = new int[2]; for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) { int c = y * 9 + x; if (cell[c] / count[c] > cell[c + 1] / count[c + 1] + .5) hash[y >> 2] |= 1 << ((y & 3) * 8 + x); }
        StringBuilder o = new StringBuilder(); double k = n; for (double v : new double[] { mean, std, sharp, colour, hash[0], hash[1], edges / k, white / k, sat / k, (dark + bright) / k, r / k, g / k, b / k }) { if (o.length() > 0) o.append(','); long whole = (long) v; if (whole == v) o.append(whole); else o.append(Math.round(v * 1e4) / 1e4); } return o.toString();
    }
}
