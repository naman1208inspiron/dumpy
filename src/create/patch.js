// The one thing the shared editor has to tell choice.js: how to make the open recap again. A test and the phone build
// stop with a clear message when the editor changes these places.
module.exports = [['async function start(r, what) { mode = what;', 'async function start(r, what) { window.makeAgain = () => start(r, what); mode = what;']];
