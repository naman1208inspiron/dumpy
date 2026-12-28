// Works a song out next to the page, so nothing stutters meanwhile.
import { write, perform } from './song.js';
onmessage = e => { const { id, o } = e.data; try { const m = perform(write(o), o); postMessage({ id, m }, m.map(x => x.buffer)); } catch (x) { postMessage({ id, bad: x.message }); } };
