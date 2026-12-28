// Stands in for the phone that the editor expects. Photos come from the page around it; nothing goes over the network.
(() => {
  const home = parent.dumpy, real = window.fetch.bind(window), phone = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), text = (t, status = 200) => new Response(t, { status }); let lock = null;
  if (!home) { location.replace('../'); return; }
  const picture = async (url, s) => { const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, s / Math.max(i.naturalWidth, i.naturalHeight)); if (k > .98) return (await real(url)).blob(); const c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92)); c.width = 0; return b; };
  window.dumpyThumb = id => home.thumb(id); window.dumpyFilm = id => home.film(id);
  window.fetch = async (u, o) => {
    if (typeof u !== 'string' || !u.startsWith('/phone/')) return real(u, o); const [path, q] = u.slice(7).split('?'), p = new URLSearchParams(q), id = p.get('id');
    try {
      if (path === 'list') return text(JSON.stringify(home.list().filter(r => r[1] >= +p.get('from') && r[1] < +p.get('to')))); if (path === 'room') return text(phone ? '1800' : '9999');
      if (path === 'thumb') return new Response(await picture(home.thumb(id), +p.get('s') || 256), { headers: { 'X-Faces': '0' } }); if (path === 'photo') return new Response(await picture(home.big(id), +p.get('s') || 1080));
      if (path === 'awake') { if (p.get('on') === '1') lock ||= await navigator.wakeLock?.request('screen').catch(() => null); else { lock?.release().catch(() => {}); lock = null; } return text(''); }
    } catch { return text('Could not read this photo', 404); } return text('', 404);
  };
})();
