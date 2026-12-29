// Lets the person leave videos out of everything Create makes. Used by the laptop and the phone app; the editor itself
// only ever sees a shorter list. Loaded after the phone bridge and before the editor.
(() => {
  const KEY = 'photosOnly', read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return only; } }; let only = false; only = read();
  const real = window.fetch;
  window.fetch = async (u, o) => { const r = await real.call(window, u, o); if (!only || typeof u !== 'string' || !u.startsWith('/phone/list?') || !r.ok) return r; return new Response(JSON.stringify((await r.json()).filter(x => x[0][0] !== 'v')), { headers: { 'content-type': 'application/json' } }); };
  const css = document.createElement('style'); css.textContent = '.use{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;margin:0 0 14px;border-radius:18px;background:rgba(255,255,255,.06)}.use button{min-height:44px;border-radius:14px;font-weight:600;font-size:14.5px;color:var(--soft);transition:background .2s,color .2s}.use button[aria-pressed=true]{background:rgba(255,255,255,.16);color:#fff}.sheet .row>.use{width:100%;margin:0}.film .sheet .use{min-width:280px}'; document.documentElement.append(css);
  // Choosing on the page that asks when counts the photos again; while a recap is open it is made again from the same days.
  function choose(on, again) { if (on === only) return; only = on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* for this visit only */ } again(); }
  const control = again => { const d = document.createElement('div'); d.className = 'use'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'What to use'); for (const [on, t] of [[false, 'Photos and videos'], [true, 'Only photos']]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', on === only); b.onclick = () => { for (const x of d.children) x.setAttribute('aria-pressed', x === b); choose(on, again); }; d.append(b); } return d; };
  function place() {
    const home = document.querySelector('.home .chips'); if (home && !home.parentElement.querySelector('.use')) home.before(control(() => window.recount()));
    const film = document.querySelector('.edit.film .sheet .panel[data-tab=Photos]'); if (film && window.makeAgain && !film.querySelector('.use')) { const row = document.createElement('div'), t = document.createElement('p'); row.className = 'row'; t.className = 'group'; t.textContent = 'Made from'; row.append(t, control(() => window.makeAgain())); film.prepend(row); }
  }
  document.addEventListener('DOMContentLoaded', () => { new MutationObserver(place).observe(document.getElementById('app'), { childList: true, subtree: true }); place(); });
})();
