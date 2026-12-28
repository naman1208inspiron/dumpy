// Create as one of the pages of the app around it: it takes over that app's colour and shows the same bar, so going in and
// out of it feels like changing pages. The app passes its colour in the address.
(() => {
  const a = new URLSearchParams(location.search).get('a'), P = window.StrewnPhone; if (/^[0-9a-f]{6}$/i.test(a || '')) { const s = document.createElement('style'); s.textContent = `:root{--a:#${a} !important}`; document.documentElement.append(s); }
  const TABS = [['home', 'Home', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 12h17M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18'], ['photos', 'Photos', 'M3.5 5h17v14h-17zM3.5 16l5-5 4 4 2.5-2.5 5.5 5.5M15.5 9.2h.01'], ['create', 'Create', 'M4 7.5h11.5V20H4zM8.5 4H20v11.5M8.2 10.9v5.7l4.6-2.85z'], ...(P?.web ? [] : [['free', 'Free up', 'M4 20h16M6 16l8.5-8.5 4 4L13 17H7zM12 10l4 4M14.5 7.5 17 5l4 4-2.5 2.5']]), ['settings', 'Settings', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5']];
  document.addEventListener('DOMContentLoaded', () => {
    const nav = document.createElement('nav'); nav.className = 'shell'; nav.setAttribute('aria-label', 'Pages');
    for (const [id, name, d] of TABS) { const b = document.createElement('button'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${name}</span>`; if (id === 'create') { b.setAttribute('aria-current', 'page'); b.onclick = () => { while (document.querySelector('.home.ask')) window.goBack(); }; } else b.onclick = () => P.go ? P.go(id) : P.leave(); nav.append(b); }
    document.body.append(nav);
  });
})();
window.filmOf ||= id => '/phone/video?id=' + id;
