# Strewn

Picks the best photos from a period and designs them as a continuous Instagram carousel (2 to 20 slides), a single page, or a recap video of a month or year, saved to the gallery. An original design with its own name, logo and layouts. Free, no account, nothing uploaded.

- **Android:** `android/build/Strewn.apk` (Android 11 or newer). It scans the phone's photos and videos itself; videos move in the Flash cuts and Zoom through recaps and appear as a still elsewhere. The app has no internet permission.
- **iPhone, without the App Store:** the same app as a web page. Put the `web` folder on any HTTPS host, open the address in Safari, then Share, Add to Home Screen. It then also opens offline. Safari does not let web pages scan the library, so the person selects photos (many at once). To save: press and hold the finished picture, then Save to Photos.

## Development

    npm run dev      stand-in phone at http://localhost:5190/?phone (web version: / or /?iphone, all designs: /dev/boards, recap styles: /dev/films)
    npm test
    npm run apk

| Path | What it is |
|---|---|
| `web/js/pick.js` | Measures photos, leaves out junk and copies, chooses the best |
| `web/js/boards.js`, `looks.js` | Twelve carousel designs, ten simple pages |
| `web/js/draw.js`, `art.js` | Drawing, stickers, paper, photo tones |
| `web/js/dates.js` | The ways a recap says when a photo was taken |
| `web/js/film.js`, `music.js`, `mp4.js` | Recap videos, original soundtracks, the video file |
| `web/js/engine.js` | The one file other apps (Dumpy) import: picking, carousels, recaps. Keep its names stable |
| `web/js/store.js` | Photos in memory |
| `web/js/source.js` | Where photos come from: Android app or files chosen in a browser |
| `web/js/app.js` | Screens and editor |
| `android` | Small Java app: photo index, face finder, gallery saving, reminders, backup video encoder. Built with the SDK tools only |

`android/signing` holds the key that updates must be signed with. Keep a copy and never share it.

Recaps run from the oldest photo to the newest and show every photo whole, over a soft copy of itself; on the designed boards a frame takes the shape of its photo. A portrait photo fills the screen alone, landscape ones stack in threes, and one or two left over get words. All good photos are used (up to 700 in the fast styles); the Photos tab leaves some out, makes a short one, or chooses from every photo of the period. The numbers at the end are off until switched on.

When Android ends the page to free memory, `MainActivity.gone` opens it again with `?lite=1`, which halves the picture memory (`store.js`), and notes it in `files/trouble.txt`. The face finder is one shared object: making one per photo filled the phone's memory.

Limits: at most 1,500 photos per dump are looked at, spread evenly over the period. Receipts and blurry photos are recognised by simple measurements, so mistakes happen; everything left out can be added back under Photos.

Known weakness: photos of computer screens are not recognised, and can become the lead photo because they are sharp and bright. A rule for them needs real examples to tune against.

## Dumpy uses this folder

The parent project includes Strewn without changing it, so these are shared and should not change unnoticed: the `StrewnPhone` method names and `/phone/` addresses in `web/js/source.js`, class names styled by `../src/create/host.css`, the sentences in `app.js` listed as `WORDS` in `../src/main/create.js`, the class names `film`, `sheet`, `panel` and the panel's `data-tab`, used by `../src/create/choice.js`, and in the Java code `moveTaskToBack(true)`, `R.drawable.mark_plain` and the bridge's `access()` line. After changing any of them run `node --test tests/create.test.js` in the parent folder.
