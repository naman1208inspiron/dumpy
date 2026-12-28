// Inside the phone app the editor is one of its pages: its name in the corner becomes the way back.
try { if (!localStorage.getItem('tint')) localStorage.setItem('tint', '"Mint"'); } catch { /* keeps the editor's own colour */ }
document.addEventListener('click', e => { if (e.target.closest('.brand')) window.StrewnPhone.leave(); });
window.filmOf ||= id => '/phone/video?id=' + id;
