import { urls } from '../../src/ui/lib.jsx';
import { blobOf, bigOf, rowOf, thumbOf, viewOf } from './store.js';
urls.thumb = thumbOf; urls.view = viewOf;
const ua = navigator.userAgent;
export const isPhone = /iPhone|iPod/.test(ua), isPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), touch = isPhone || isPad || /Android/.test(ua), isMac = /Macintosh/.test(ua) && !isPad, isAndroid = /Android/.test(ua);
// Instagram, LinkedIn and others open links in a small browser of their own. It cannot install anything, and may forget the photos.
export const inApp = /Instagram|FBAN|FBAV|FB_IAB|LinkedInApp|Twitter|Snapchat|Line\/|MicroMessenger|; wv\)/.test(ua) || ((isPhone || isPad) && !/Safari\//.test(ua) && navigator.standalone !== true), isNew = +(/Version\/(\d+)/.exec(ua)?.[1] || 0) >= 26, isChromeIos = /CriOS/.test(ua);
export const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\//.test(ua), installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const ends = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
export const file = (blob, name) => { const e = ends[blob.type]; return new File([blob], e && !new RegExp(`\\.${e}$`, 'i').test(name) ? name.replace(/\.\w{2,5}$/, '') + '.' + e : name, { type: blob.type }); };
export const canShare = files => !!navigator.canShare?.({ files });
export function download(files) { files.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }, i * 180)); }
/** Hands files on. When the browser wants a fresh tap first, `window.ready` shows them with a button. */
export async function give(files, how) {
  if (how === 'save' && !touch) { download(files); return 'saved'; } if (!canShare(files)) { if (touch) window.ready?.(files); else download(files); return touch ? 'asked' : 'saved'; }
  try { await navigator.share({ files }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; window.ready?.(files); return 'asked'; }
}
// What the phone app's viewer asks for.
export async function act(what, id) { if (what !== 'send') return; const film = id[0] === 'v', r = rowOf(id), b = await blobOf(id, film ? 'film' : 'big'); if (b) await give([file(b, r?.name || 'photo')], 'share'); }
export { bigOf };
