// Stands in for the phone that strewn/web expects: photos come from the library, finished files go to Pictures\Dumpy.
(() => {
  const here = new URLSearchParams(location.search), APP = 'vault://app', tell = m => parent.postMessage(m, APP), real = window.fetch.bind(window);
  const post = async (u, body = '') => { const r = await real(u, { method: 'POST', body }); const t = await r.text(); if (!r.ok) throw new Error(t || 'That did not work. Try again.'); return t; };
  const answer = (id, job) => { job.then(v => window.phoneAnswer(id, true, v), e => window.phoneAnswer(id, false, e.message)); };
  let about = here.get('about') || '';
  window.StrewnPhone = {
    access: () => 'all', ask: id => answer(id, Promise.resolve('all')), settings() {}, opened: () => { const a = about; about = ''; return a; }, reminding: () => false, remind: id => answer(id, Promise.resolve('off')),
    awake: on => { tell({ busy: on }); post('/phone/awake?on=' + (on ? 1 : 0)).catch(() => {}); },
    begin: (id, name, type) => answer(id, post(`/phone/begin?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`)), add: (id, file, part) => answer(id, post('/phone/add?file=' + file, part)),
    finish: (id, file) => answer(id, post('/phone/finish?file=' + file).then(v => { tell({ saved: 1 }); return v; })), drop: file => { post('/phone/drop?file=' + file).catch(() => {}); }, share: (id, list) => answer(id, post('/phone/share', list)),
    sound: id => answer(id, Promise.reject(new Error('This laptop cannot add music'))), video: id => answer(id, Promise.reject(new Error('This laptop cannot make videos'))), frame() {}, ended() {},
  };

  // Still pictures out of videos are made by Windows (see src/main/create.js). Only clips that move open the video here,
  // in one player: an open 4K video takes some 600 MB of graphics memory, and when that runs out Windows ends the app.
  // So clips move while there is plenty of memory, and are stills otherwise.
  const sizes = new Map(); let room = 0, asked = -9e9; const enough = async id => { if (performance.now() - asked > 1000) { asked = performance.now(); room = +await (await real('/phone/room')).text().catch(() => 0) || 0; } return room > (now === id ? 500 : (sizes.get(id) || 9999) <= 1920 ? 1200 : 2200); };
  const player = document.createElement('video'), line = [], kept = new Map(); player.muted = true; player.preload = 'auto'; let now = null, working = false, rest = 0;
  const once = (v, ok, ms) => new Promise((yes, not) => { const end = f => () => { clearTimeout(t); v.removeEventListener(ok, a); v.removeEventListener('error', b); f(); }, a = end(yes), b = end(() => not(new Error('no picture'))), t = setTimeout(b, ms); v.addEventListener(ok, a); v.addEventListener('error', b); });
  const pause = ms => new Promise(ok => setTimeout(ok, ms)), shut = async () => { if (now === null) return; halt(); now = null; player.removeAttribute('src'); player.load(); await pause(120); };
  // Pictures already taken from the last few clips. In a transition two clips are on screen at once; without these the
  // one player would have to go back and forth between them for every picture.
  const clips = new Map(), took = window.clipStats = { asked: 0, had: 0, opened: 0, looked: 0 }; let run = null;
  const find = (id, s, t, d = .035) => (clips.get(id) || []).filter(x => x.s === s && Math.abs(x.t - t) < d).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
  const passed = async (r, t) => { while (run === r && r.last < t) await Promise.race([new Promise(ok => { r.wake = ok; }), pause(500).then(() => { if (run === r && performance.now() - r.seen > 450) halt(); })]); };
  async function take(j) {
    took.asked++; const known = ends.get(j.id), place = end => Math.max(0, Math.min((end > 9 ? end / 3 : 0) + j.at, end - .12)); if (known !== undefined) { const x = find(j.id, j.s, place(known)); if (x) { took.had++; return x.blob; } }
    if (now !== j.id) { if (run) await passed(run, Math.min(run.until, run.want + .45)); await shut(); took.opened++; now = j.id; const ready = once(player, 'loadeddata', 9000); player.src = '/phone/video?id=' + j.id; await ready; ends.set(j.id, player.duration || 0); while (clips.size > 5) clips.delete(clips.keys().next().value); if (!clips.has(j.id)) clips.set(j.id, []); }
    // A clip is asked for picture by picture. Finding each place takes far longer than letting it play, so the first
    // question starts it and the pictures that follow are taken as they pass.
    const v = player, t = place(v.duration || 0); if (run && run.s === j.s && t <= run.until && t >= run.from) { run.want = t; await passed(run, t); }
    const had = find(j.id, j.s, t); if (had) { took.had++; return had.blob; } halt(); took.looked++; if (Math.abs(v.currentTime - t) > .004) { const there = once(v, 'seeked', 6000); v.currentTime = t; await there; }
    if (!v.videoWidth) throw new Error('no picture'); const first = shoot(j.s, t); roll(j.s, t, Math.min((v.duration || 0) - .05, t + 1)); return first.blob;
  }
  const ends = new Map(), halt = () => { if (run) { const r = run; run = null; player.pause(); r.wake?.(); } };
  function shoot(s, t) { const v = player, k = Math.min(1, s / Math.max(v.videoWidth, v.videoHeight)), c = new OffscreenCanvas(Math.round(v.videoWidth * k), Math.round(v.videoHeight * k)); c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height); const x = { s, t, blob: c.convertToBlob({ type: 'image/jpeg', quality: .92 }) }; x.blob.catch(() => {}); clips.get(now)?.push(x); return x; }
  function roll(s, from, until) {
    if (until - from < .1 || document.hidden) return; const r = run = { s, from, want: from, last: from, until, seen: performance.now() };
    const see = (_n, m) => { if (run !== r) return; r.seen = performance.now(); if (m.mediaTime > r.last + .028) { shoot(s, m.mediaTime); r.last = m.mediaTime; } r.wake?.(); if (m.mediaTime >= until) return halt(); player.requestVideoFrameCallback(see); };
    player.requestVideoFrameCallback(see); player.play().catch(halt);
  }
  async function work() {
    if (working) return; working = true; clearTimeout(rest);
    while (line.length) { const i = Math.max(0, line.findIndex(j => j.id === now)), [j] = line.splice(i, 1); try { if (!await enough(j.id)) throw new Error('no memory'); j.ok(await take(j)); } catch (e) { await shut(); j.no(e); } }
    working = false; rest = setTimeout(shut, 1500);
  }
  // The same picture is asked for again when a video is saved after its preview; it is kept, up to 60 MB in all.
  let held = 0; function still(id, at, s) {
    const key = [id, at, s].join(), had = kept.get(key); if (had) return had;
    const p = new Promise((ok, no) => { line.push({ id, at, s, ok, no }); work(); }); kept.set(key, p);
    p.then(b => { held += b.size; for (const [k, q] of kept) { if (held < 6e7) break; kept.delete(k); q.then(x => { held -= x.size; }, () => {}); if (k === key) break; } }, () => kept.delete(key)); return p;
  }
  window.fetch = async (u, o) => {
    const m = typeof u === 'string' && /^\/phone\/(list|frame)\?/.exec(u); if (!m) return real(u, o); if (m[1] === 'list') { const r = await real(u, o); r.clone().json().then(l => { for (const x of l) sizes.set(x[0], Math.max(x[2], x[3])); }, () => {}); return r; }
    const q = new URLSearchParams(u.split('?')[1]), id = q.get('id'), none = () => new Response(null, { status: 404 }); if (id[0] !== 'v' || !await enough(id)) return none(); try { return new Response(await still(id, q.get('at') / 1000, +q.get('s') || 1080)); } catch { return none(); }
  };

  window.filmOf = window.dumpyFilm || (id => '/phone/video?id=' + id);

  // A mouse and keys instead of fingers: scrolling resizes what is chosen, with Shift it turns.
  const hold = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = function (id) { if (id < 9e5) hold.call(this, id); };
  const chosen = () => document.querySelector('.sel'), key = t => [...document.querySelectorAll('.sel button')].find(b => b.textContent === t)?.click();
  addEventListener('wheel', e => {
    const c = e.target; if (!e.isTrusted || !(c instanceof HTMLCanvasElement) || !c.closest('.stage') || !chosen()) return; e.preventDefault(); e.stopImmediatePropagation(); const d = e.deltaY || e.deltaX;
    if (!e.shiftKey) { c.dispatchEvent(new WheelEvent('wheel', { deltaY: d, ctrlKey: true, cancelable: true })); return; }
    const x = e.clientX, y = e.clientY, a = d / 1400, R = 80, at = (type, n, r) => c.dispatchEvent(new PointerEvent(type, { pointerId: 9e5 + n, clientX: x + Math.cos(r + n * Math.PI) * R, clientY: y + Math.sin(r + n * Math.PI) * R }));
    at('pointerdown', 0, 0); at('pointerdown', 1, 0); at('pointermove', 0, a); at('pointermove', 1, a); at('pointerup', 0, a); at('pointerup', 1, a);
  }, { capture: true, passive: false });
  // Sideways rows of choices move with an ordinary mouse wheel.
  addEventListener('wheel', e => { const s = e.target.closest?.('.shelf'); if (s && !e.deltaX && s.scrollWidth > s.clientWidth) { s.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  addEventListener('keydown', e => { const typing = e.target.matches?.('input[type=text],input[type=date]'); if (e.key === 'Escape') window.goBack?.(); else if (typing) return; else if (e.key === 'Delete' && chosen()) key('Delete'); else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) document.getElementById('undo')?.click(); });

  const tint = document.createElement('style'), paint = a => { if (/^#[0-9a-f]{6}$/i.test(a || '')) tint.textContent = `:root{--a:${a} !important}`; }; paint('#' + here.get('a')); document.documentElement.append(tint);
  addEventListener('message', e => { if (e.origin === APP && e.data.glow) paint(e.data.glow); });
})();
