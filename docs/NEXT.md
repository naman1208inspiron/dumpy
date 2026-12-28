# Dumpy: what we build next, in order

One task at a time. Each is built and tested on the laptop, then waits for a yes.

The promise: **your phone is full, your laptop has room. Connect, free up space, done.**

| # | Task | Done when |
|---|---|---|
| 1 | **New look, name and logo (laptop).** Deep black glass, colours people can change. The photo globe is Home and stays there for good: it fills the screen, plays videos, and opens any photo as a full-screen story. Zooming in goes inside it, with the photos all around in the order they were taken. Around it: rings of time, light between photos taken close together, waves, and round covers that open stories | Every screen checked in the running app; scrolling stays smooth; motion can be turned off |
| 2 | **Ultra-fast cleaning by cable.** Copies are checked ahead, right after a backup. Plugging in needs no scan; each file is only confirmed unchanged before it goes | Measured faster than today with the stand-in phone; a changed or damaged copy is never treated as safe |
| 3 | **Phone app in the new look (Android), with the photo globe and live sync.** Home is the same turning globe, made of the photos on the phone; touch turns it, pinching goes inside, a tap opens a photo or video as a story. Back up now, how often, free up space from the phone. Take a photo and it appears on the laptop by itself; the phone then shows that it is safe on the laptop | APK builds; its server passes every test with the laptop app; time from new photo to laptop measured with the stand-in phone |
| 4 | **iPhone by cable, as complete as Apple allows.** Backup starts when plugged in, fast cleaning, clear warning about iCloud Photos | Works with the stand-in; exact steps written for a real iPhone |
| 5 | **Installer, APK and a short test list.** One name everywhere, old libraries still open | Installs, runs and uninstalls without touching the library |

Only a real phone can prove: true speed over the cable, overnight backup, restart after reboot, and iPhone deletion.

## Live sync: how it will work

- **Phone:** Android tells the app when a photo is added ([MediaStore](https://developer.android.com/reference/android/provider/MediaStore.MediaColumns) also numbers every change). Files still being written cannot be opened, so they are sent once finished.
- **Laptop:** already keeps one line open to the phone. Today it waits 40 seconds for a burst to end, and 10 minutes between backups. Live sync asks only "what changed since number N?" and copies just that, so it needs neither wait nor a full look at 50,000 photos.
- **Received tick:** after the copy is checked, the laptop tells the phone, and the phone shows it.
- **Limit:** with the screen off, unplugged and still, Android [suspends network access](https://developer.android.com/training/monitoring-device-state/doze-standby). The person can exempt the app once; Samsung and Xiaomi have extra switches. Whatever is missed is copied at the next contact.
- iPhone: not possible without an iPhone app, and even then Apple decides when it runs.

Not in this plan: an iPhone app over Wi-Fi. It needs a 99 USD a year Apple account and a real iPhone.

## State on 25 December 2026 (launch 31 December 2026; no approval needed between tasks)

Built: globe with 360° scroll, film ribbon, orbs and fireworks; fast cleaning by cable; phone app with globe, live sync and received ticks; Create on laptop and phone from the shared `strewn/` editor, unchanged; iPhone guidance; folder import with a No date tab; photos-only posts and recaps; large files copied first while scanning; recaps with every good photo whole, five more fast styles and six ways to show dates; the year unrolled; hiding photos; sharing to WhatsApp and Telegram (`src/main/share.js`, `helper/Share.cs`); the phone app works without a laptop; installer and APK 0.9.3 in `release-0.9.3`.

How Create fits in: `src/main/create.js` serves `strewn/web` at `vault://create/`, `src/create/host.js` is the phone bridge it expects, `host.css` the wide layout. `phone-app/build.mjs` compiles `strewn/android/src` into the APK. Both stop with a clear message if the editor changes something they rely on.

Not checked on any real phone: see `docs/TEST-LIST.md`.

Not built: leaving food photos out of recaps. Nothing on the laptop or phone can recognise food offline; it needs a small recognition model to be added.

Open: signed installer (costs money), licence decision, name check (an iPhone app "Dumpy - Photo Dump" exists), where to publish the downloads.

Memory rules learned on 25 December 2026 (this laptop often has under 1 GB left for programs): an open 4K phone video costs about 600 MB of graphics memory. Stills out of videos come from Windows (`shellStill`), never from a video element. Only one video is open at a time, and only while `room()` says there is space. The globe is put away while Create is open. Test Create with the real videos, not only thumbnails.

Phone app builds: `aapt2 link -A` on Windows stores file names with backslashes, which Android cannot open (black screen with an upside-down robot, 0.9.0 and 0.9.1). `phone-app/build.mjs` adds the files itself, and `phone-app/inside.mjs` stops the build if a name is wrong. Test the phone screens from the APK, never from the build folder.

Imported folders: only a camera date or a date in the file name is trusted. Everything else has `date_source='guess'`, is stored in `<person>/No date`, and stays out of the globe, the timeline and recaps until it gets a date.
