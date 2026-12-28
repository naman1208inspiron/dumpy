// Backs phones up by themselves. Decides which phone is due and runs one at a time; the copying itself is the
// same guarded import a person starts by hand. Nothing here ever deletes anything.
const { due, clean } = require('./engine/schedule');
const MIN = 6e4, DAY = 864e5;

class Auto {
  // lib(): the open library or null. phones(): connected phones. busy(): a scan or copy is running. run(key): one backup.
  constructor({ lib, phones, busy, run, changed = () => {}, now = Date.now, settle = 40000, gap = 10 * MIN, paused = () => false }) { Object.assign(this, { lib, phones, busy, run, changed, now, settle, gap, paused }); this.mem = new Map(); this.running = null; }
  of(key) { let m = this.mem.get(key); if (!m) this.mem.set(key, m = { fails: 0, until: 0, arrived: 0, mark: undefined, markAt: 0, forced: false }); return m; }

  // Called whenever something may have changed: a phone came or went, its photos changed, a minute passed, the laptop woke up.
  notice() {
    const t = this.now(), here = new Set();
    for (const p of this.phones()) {
      if (!p.ready) continue; here.add(p.key); const m = this.of(p.key);
      if (!m.arrived) { m.arrived = t; if (m.gone) { m.until = 0; m.fails = 0; m.gone = false; } }
      if (p.mark != null && p.mark !== m.mark) { if (m.mark !== undefined) m.markAt = t; m.mark = p.mark; }
    }
    for (const [k, m] of this.mem) if (!here.has(k)) m.arrived = 0;
  }
  state(p, row) {
    const m = this.of(p.key), t = this.now(), plan = clean(row?.plan), last = row?.last_ok || 0;
    // Over Wi-Fi the phone says when it has something new. That is only a hint: once a day everything is compared anyway.
    // A cable phone cannot say, so it is looked at once each time it is plugged in.
    const fresh = p.mark != null ? p.mark !== row?.mark : m.arrived > last, changed = !last || fresh || t - last > DAY;
    const d = due(plan, { last, now: t, charging: p.charging ?? null, changed });
    // A phone that can name its new photos sends them right away; the others need a full look, so they wait a little.
    const settle = p.live ? Math.min(this.settle, 1500) : this.settle, gap = p.live ? 0 : this.gap, settling = plan.mode === 'new' && last && d.due && (t - m.markAt < settle || (t - last < gap && p.mark != null)); // let a burst of photos finish
    const wake = !d.due ? d.next : settling ? Math.max(m.markAt + settle, p.mark != null ? last + gap : 0) : m.until > t ? m.until : null;
    return { ...d, plan, wake, held: m.until > t ? m.until : 0, go: m.forced || (d.due && !settling && m.until <= t && !this.paused()) };
  }
  // What the screens show for every phone the library knows or that is connected now.
  list() {
    const lib = this.lib(); if (!lib) return []; const rows = new Map(lib.phones().map(r => [r.device, r])), here = new Map(this.phones().map(p => [p.key, p]));
    return [...new Set([...rows.keys(), ...here.keys()])].map(key => {
      const r = rows.get(key), p = here.get(key), s = this.state(p || { key }, r);
      return { key, name: p?.name || r?.name || null, os: p?.os || r?.os || null, wifi: key.startsWith('wifi:'), here: !!p, ready: !!p?.ready, problem: p?.problem || null, person: r?.profile_id ?? 1, plan: r?.plan ? s.plan : null, skip: r?.plan?.skip || [], only: r?.plan?.only || '',
        last: r?.last_ok || null, tried: r?.last_try || null, error: r?.error || null, waiting: r?.waiting ?? null, copied: r?.copied || 0, seen: r?.seen || null, next: s.next, late: s.late, hold: s.waiting, held: s.held, running: this.running === key };
    });
  }
  // How long until some connected phone needs another look; null when only news from outside can change anything.
  rest() {
    const lib = this.lib(); if (!lib || this.running) return null; const rows = new Map(lib.phones().map(r => [r.device, r])), t = this.now();
    const l = this.phones().filter(p => p.ready).map(p => this.state(p, rows.get(p.key)).wake).filter(w => w > t); return l.length ? Math.min(...l) - t : null;
  }
  force(key) { const m = this.of(key); m.forced = true; m.until = 0; return this.tick(); }
  async tick() {
    this.notice(); const lib = this.lib(); if (this.running || this.busy() || !lib) return;
    const rows = new Map(lib.phones().map(r => [r.device, r]));
    const next = this.phones().filter(p => p.ready).map(p => ({ p, r: rows.get(p.key) })).filter(x => this.state(x.p, x.r).go).sort((a, b) => this.of(b.p.key).forced - this.of(a.p.key).forced || (a.r?.last_ok || 0) - (b.r?.last_ok || 0))[0];
    if (!next) return;
    const { p } = next, m = this.of(p.key), began = this.now(), mark = p.mark ?? null; m.forced = false; this.running = p.key; lib.savePhone(p.key, { last_try: began, name: p.name, os: p.os }); this.changed();
    let r; try { r = await this.run(p.key); } catch (e) { r = { status: 'error', error: e.message }; }
    this.running = null; const t = this.now();
    if (this.lib() !== lib) return this.changed(); // another library was opened meanwhile
    const failed = r.failed?.length || 0, whole = r.status === 'done' && !r.partialScan && !r.failedFolders;
    if (whole && !failed) { m.fails = 0; m.until = 0; lib.savePhone(p.key, { last_ok: began, mark, error: null, copied: r.copied || 0, waiting: r.later || 0, warned: null }); }
    else if (r.status === 'paused' || r.error === 'STOPPED') m.until = t + 60 * MIN; // the person stopped it; leave them in peace for a while
    else if (r.error === 'BUSY') m.until = t + MIN;
    else { m.fails++; m.gone = r.error === 'DEVICE_GONE'; m.until = t + [5, 15, 60][Math.min(m.fails, 3) - 1] * MIN; lib.savePhone(p.key, { error: r.error || (failed ? `${failed} ${failed === 1 ? 'file' : 'files'} could not be copied` : 'Some folders on the phone could not be read'), ...(r.left != null && { waiting: r.left }) }); }
    this.changed(p.key, r); return this.tick();
  }
}
module.exports = { Auto };
