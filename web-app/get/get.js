// Offers the right version first. A link opened inside Instagram or LinkedIn is told to move to the real browser.
(() => {
  const ua = navigator.userAgent, go = document.getElementById('go'), note = document.getElementById('note'), links = document.querySelectorAll('.all a');
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua), mac = /Macintosh/.test(ua) && !ios, windows = /Windows/.test(ua);
  const inside = /Instagram|FBAN|FBAV|FB_IAB|LinkedInApp|Twitter|Snapchat|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua));
  const set = (text, link, more) => { go.textContent = text; go.href = link.href; note.textContent = more; };
  if (ios) set('Open Dumpy', links[2], 'Then add it to your Home Screen. Dumpy shows you how.'); else if (android) set('Download for Android', links[1], 'Your browser asks once to allow installing it.'); else if (mac) set('Open Dumpy', links[2], 'In Safari, choose File, then Add to Dock.'); else if (windows) set('Download for Windows', links[0], 'If Windows does not know the maker, choose More info, then Run anyway.');
  if (inside) note.textContent = 'First open this page in ' + (android ? 'Chrome' : 'Safari') + ': tap the three dots in the corner, then Open in browser. Installing does not work from here.';
})();
