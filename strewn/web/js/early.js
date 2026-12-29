// Runs in a page nobody sees while the app is open: looks at the photos of this year and the last, so that making
// something can start at once. One photo at a time, with pauses, and it ends when everything has been looked at.
window.StrewnPhone ||= {}; const { recall, remembered, measure, spread } = await import('./ahead.js'), rest = ms => new Promise(ok => setTimeout(ok, ms));
await recall(); let n = 0; try {
  const all = (await (await fetch(`/phone/list?from=${new Date(new Date().getFullYear() - 1, 0, 1).getTime()}&to=${Date.now() + 864e5}`)).json()).map(([id, t]) => ({ id, t })).filter(p => !remembered(p)).slice(0, 9000);
  for (const p of spread(all)) { while (document.hidden) await rest(1500); try { await measure(p); n++; } catch { /* the next one */ } await rest(6); }
} catch { /* there is always the next start */ }
await rest(900); parent.postMessage({ looked: n }, '*');
