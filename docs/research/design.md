# Design report: laptop and phone apps

**Evidence and limits.** Mobbin refused every search (paid plan required), so I used public product pages, help pages and platform guidance, plus the app's source and 13 screenshots in `.cache`. I had no phone app screenshot; phone findings come from reading its code. "Seen" means observed. "Choice" means my judgement.

## 1. Laptop navigation

Five tabs: **Backup, Free up space**, a gap, **Photos, Albums**, and **Settings** at the bottom.

Seen: today's rail has eight tabs plus a Wi-Fi button and a phone name. [Immich](https://immich.app/)'s sidebar shows ten entries, with storage and server status pinned below. Android guidance says [three to five destinations](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns) for a navigation bar.

**No Home tab.** Its only job would be "is everyone safe?", and Backup answers that in its headline. The app opens on Backup.

| Feature | Lives in | Why |
|---|---|---|
| Every phone, its owner, status, schedule and folders | Backup | One row per phone; click for details |
| Add a phone (Wi-Fi, cable, iPhone, folder, memory card) | Backup, top right | Replaces "Connect over Wi-Fi" |
| Live progress | Backup, and the bottom bar elsewhere | Keep the existing `Dock` |
| Large, Recent, Old, Everything; Map and List | Free up space | Same tool, clearer name than "Clean phone" |
| Timeline, search, date wheel, slideshow, person filter | Photos | Ways of looking at one library |
| On this day | Strip at the top of Photos, only when it has photos | Often empty as a tab |
| Favourites | First tile in Albums | It is a collection |
| Trash | Last row in Albums, with its count | Rare; delete already offers Undo |
| Library folder, second copy, start with Windows, appearance, history, shortcuts | Settings | Set once |
| "Only copy" warning | Backup, linking to Settings | Too important to stay in Settings |

## 2. Phone navigation

Three bottom tabs: **Backup, Free up space, Settings**.

- **Backup:** status, last backup, waiting count, "Back up now", schedule.
- **Free up space:** one amount, one button, what stays.
- **Settings:** laptops, whose phone, folders, battery and notification access, turn off.

There is no gallery: every phone already has one. Later, a **Family** tab could show the laptop's photos on both phones at home. Reserve that place; do not ship it empty.

## 3. Flows and copy

### First run, laptop
1. "Keep every photo. Get your phone back." Library folder is prefilled. Button: **Create library**.
2. "Keep backing up when this window is closed?" "Photo Vault stays by the clock and starts with Windows." **Yes, keep it running** / **Only when it is open**
3. Goes straight to Add a phone.

### First run, phone
1. "Let Photo Vault see your photos. They go straight to your own laptop, never to the internet. Choose Allow all, or the backup will miss some." **Allow photos** / **Not now**
2. "Connect your laptop" (below).
3. After the first backup starts, ask for notifications: "Get told if backups stop?" Then battery: "Let backups finish with the screen off?"

Android advises asking [in context, with a reason and a way to decline](https://developer.android.com/training/permissions/requesting). Today `askPhotos()` requests photos and notifications together.

### Pairing: one click, one tap, no typing
1. Laptop, **Add a phone**: "Point your phone's camera here to get the app." The QR opens the download page. Below: "Already have it? Open it now."
2. Laptop finds the phone: "Found Asha's phone." **Connect**
3. Both show the same six digits. Phone: "Is this number on your laptop?" **Yes, connect** / **No**
4. Laptop: "Whose phone is this?" **Asha** (typed once) / **Someone else**

Fallback link: "Type a code instead", which is today's method. [WhatsApp](https://faq.whatsapp.com/1317564962315842?cms_platform=android) also keeps an eight-character code as the alternative to its QR. The QR here only downloads, so the phone app needs no camera permission or scanner. **Engineering check:** the digits must be derived from both devices' keys with a commitment step, or someone on the network could forge a match.

iPhone choice: "iPhone backs up by cable for now. Plug it in, unlock it and tap Trust." Replace this if the iPhone research finds a better route.

### How often
Asked once after pairing, editable on either device, stored once per phone.

> **When should Asha's phone back up?**
> (•) When there are new photos. *Recommended*
> ( ) Every [6] hours
> ( ) Every day, around [9:00 pm]
> ( ) Every week, on [Sunday], around [9:00 pm]
> ( ) Only when I press Back up now
> [ ] Only while charging
> "Works when the phone and laptop are on the same Wi-Fi. If one is away, the backup runs when both are back."

- These match `src/main/engine/schedule.js` (hours 1, 3, 6, 12).
- Say "around". Android 14 [denies exact alarms by default](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms) to most new apps.
- **No home Wi-Fi picker on the phone.** Reading the network name needs location access, set to "Always" on Android 13 and later ([PhotoSync](https://www.photosync-app.com/support/android/answers/android-autotransfer-howto)). Reaching the paired laptop is a sufficient test. If people want the limit, put "Only on this Wi-Fi" on the laptop.

### Second person
**Add a phone**, pair, then "Whose phone is this?" **Someone else**, name, colour. "Show Ravi's photos to everyone who uses this laptop?" **Yes, in Everyone** / **Only under Ravi**. Then: "This keeps the view tidy. It is not a lock: anyone using this laptop can open the folder."

[Ente](https://ente.com/help/photos/faq/) keeps family members' photos separate unless shared, so ask rather than assume.

### Cleaning the phone
1. Phone: "Free up 12.4 GB. 3,120 photos and videos older than 30 days have a checked copy on Home laptop."
2. **Free up 12.4 GB**. "Checking the laptop copies first."
3. Android's own delete question appears.
4. "12.4 GB freed. 2 files stayed because their copies did not match."

Google Photos also puts the [amount in the button](https://support.google.com/photos/answer/6128843?hl=en&co=GENIE.Platform%3DAndroid) and may keep items under 30 days old. If the laptop is away: "Your laptop must be on to check the copies. Nothing was deleted." Laptop keeps its fuller tool; its button stays "Back up and delete" when copies are missing.

### When things are not normal

| State | Phone | Laptop |
|---|---|---|
| Cannot reach the other | "Can't see Home laptop. It may be off, asleep or on another Wi-Fi. 14 photos will go when it's back." | "Asha's phone is away. Last backup today, 9:04 am." |
| Missed time | "Last night's backup was missed. It will run when both are on." | Same |
| No backup for 3 days (weekly: 9) | "14 photos are only on this phone. Last backup Monday." **Try now** | Row moves to the top: "Not backed up since Monday" **See how to fix** |
| 7 days | One notification, then at most one a week | One Windows notification |

Being away is neutral, not an error. Never claim to know *why* the laptop is missing. "How to fix" lists three checks: laptop awake, same Wi-Fi, Photo Vault running.

## 4. Wireframes

Laptop, Backup:
```
+--------------+----------------------------------------------------+
| Photo Vault  |  Everything is backed up            [+ Add a phone] |
|              |  4,212 photos and videos, checked today at 9:04 am |
|[Backup       |  [arrived today: 7 prints in a row]     See photos |
| Free up space|                                                    |
|              |  (A) Asha's phone    All safe      [Back up now] > |
| Photos       |      New photos, any time                          |
| Albums       |  (R) Ravi's phone    14 waiting    Phone is away > |
|              |      Every day, around 9 pm                        |
|              |                                                    |
| Settings     |  ! 820 files exist only here. [Make a second copy] |
+--------------+----------------------------------------------------+
Phone row opened: When to back up / Folders / Recent backups / Remove
```
Laptop, Free up space:
```
 Free up space on [Asha's phone v]                       Scan again
 [Large 2.1 GB] [Old 8.8 GB] [Recent 1 GB] [Everything 14 GB]
 [All|Videos|Photos]                                   [Map|List]
 +------------ size map, unchanged -------------+
 2.1 GB, 31 selected     All have checked copies  [Delete from phone]
```
Laptop, Photos and Albums:
```
 Photos  [Everyone|Asha|Ravi]  [search] [All|Photos|Videos] Slideshow
 On this day: 3 prints from 2024                       | date wheel |
 Thursday, 24 December  [ justified grid ]             | calendar   |

 Albums                                                 [New album]
 [Favourites] [Goa trip] [Family]                 Trash, 12 items >
```
Laptop, Settings: one 720 px column in this order: Library, Second copy, Running in the background, Appearance, History, Keyboard.

Phone:
```
 BACKUP                 FREE UP SPACE           SETTINGS
 Everything is safe     Free up 12.4 GB         This is Asha's phone  >
 on Home laptop         3,120 items older than  Home laptop, connected>
 Today, 9:04 am         30 days have a checked  + Add another laptop
 [phone ~~~ laptop]     copy on Home laptop.    Folders to back up    >
 [Back up now]          What stays:             Run with screen off  On
 When: new photos,      newer than 30 days,     Notifications        On
 any time   Change      anything unchecked      Turn off Photo Vault
 [Backup|Free|Settings] [Free up 12.4 GB]       [Backup|Free|Settings]
```

## 5. Visual direction

**Idea: colour means safe.** A cyanotype starts blank and turns blue; ours start blue and gain colour once the laptop copy is checked. Uncopied photos in Backup are blue prints, verified ones are full colour. Always add text or a tick, so colour is never the only signal.

| Role | Light | Dark |
|---|---|---|
| Rail | `#0B3468` | `#061A33` |
| Page | `#E9F1F9` | `#0A2342` |
| Sheet | `#FFFFFF` | `#113159` |
| Raised, selected | `#D5E5F3` | `#19426F` |
| Text | `#0B2545` | `#EDF5FC` |
| Quiet text | `#45627F` | `#A9C6E0` |
| Link | `#0F5FA6` | `#8CCBF7` |
| Control border | `#6F8DAA` | `#5B86AF` |
| Main button | `#FFB627` with `#0B2545` text | same |
| Safe text | `#0B6B58` | `#5FD6B5` |
| Notice (background, text) | `#FFE9BC`, `#0B2545` | `#3D3520`, `#FFE3A6` |
| Delete button, white text | `#C4281F` | `#D0342B` |
| Error text | `#C4281F` | `#FF9C92` |

Computed ratios: every text pairing above is at least 4.9:1 on the surfaces it is meant for; control borders are at least 3:1 on page and sheet. Marigold is only 1.5:1 on the light page, so never use it there for text, icons or focus. Focus ring: link colour on light surfaces, marigold on dark.

People, always with an initial in `#061A33`: `#2FA58C`, `#E2725B`, `#4C9BE8`, `#A874C8`, `#8FA83A`.

**Rules**
- Marigold marks the one main action per screen. Red marks deleting and errors only.
- The current tab takes the page colour and joins the page edge, like a folder tab.
- Three depths: page (flat), sheet (1 px separator, `#C4D6E6` light or `#285582` dark), floating (`0 18px 48px -12px #061A3380`). Remove the glossy button gradients.
- Radii: photos 3, controls 10, sheets 16, dialogs 20. Photos look like prints, not cards.
- One bold gesture: the Backup header sits on a deep blue panel (`#0B3468` to `#1769B5`) with an uneven brushed edge, like hand-coated paper. Use it nowhere else.

**Type.** Bricolage Grotesque for headings and amounts, Hanken Grotesk for the rest. Laptop px: 13, 15 body, 17, 22, 34 title, 56 headline. Phone sp: 14, 16 body, 18, 22, 32 title, 44 amount. Sentence case, tabular figures.

## 6. Motion

[NN/g](https://nngroup.com/articles/animation-duration): most animations 100 to 500 ms, frequent ones shorter. Only the signature exceeds that, because it shows background work and blocks nothing.

| Animation | Trigger | Timing | Says | Reduced motion |
|---|---|---|---|---|
| **Developing print** (signature) | A file starts, then passes its check | Travel 600 ms `cubic-bezier(.3,0,.1,1)`; stays blue until checked; colour 900 ms ease-out | It arrived and is safe | Print appears in colour with a tick |
| Devices join | Pairing accepted | 350 ms ease-out | You are connected | Line drawn at once |
| Tab joins page | Tab click | 180 ms `cubic-bezier(.2,.8,.2,1)` | Where you are | Instant |
| Space opens | Deletion confirmed by the phone | Tiles shrink 300 ms ease-in; amount updates | What was freed | Instant |
| Status settles | Backup finishes with new files | Tick drawn 320 ms ease-out | You can stop watching | Static tick |

**Signature detail.** On the phone, a blue print slides from the phone outline toward the laptop. On the laptop, the same photo enters from the left edge and develops in the Backup strip. The two need not be frame-synced. Show at most one print every 1.2 seconds however fast files move. If a check fails, the print stays blue and is listed. `Work.jsx` already has a 2.2-second blue-to-colour effect, but it runs on a timer; tie it to the real check. Keep the bar, count and time left: NN/g advises [percent done for waits over 10 seconds](https://nngroup.com/articles/progress-indicators).

## 7. Five problems to fix first

1. **Automatic backup is hidden and stops with the window.** The only control is a checkbox inside the Wi-Fi dialog (`src/ui/Phone.jsx`, `WifiDialog`; seen in `x2-list`), and `src/main/main.js` quits when windows close.
2. **Pairing is work.** People must move an app file to the phone themselves, then type eight characters (`Phone.jsx`, `MainActivity.java`; seen in `w1-pair`).
3. **The app opens on deleting, and the rail shows two selections.** `src/ui/main.jsx` starts on `clean`, with matching files already ticked. The permanent yellow button competes with the current tab (`styles.css`, `.lead`; seen in `n8-backup`).
4. **The dark theme is flat and errors are hard to read.** Sheet against page is 1.22:1; red error text on a dialog is 3.03:1 (`styles.css`; seen in `w1-pair`). Messages also cover the page header (`x1-all`, `x3-auto`), and size labels collide with ticks on small tiles (`Phone.jsx`, `SizeMap`). Move messages to the bottom, above the progress bar.
5. **The phone never says "you are backed up", and cannot animate.** It shows files sent since the service started, with no last backup time. `MainActivity.draw()` removes and rebuilds every view on each change, about once a second while sending, which would restart animations and can drop screen reader focus. Build views once and update them.

## Questions for the product owner

1. The yellow "Clean phone" button may have been the user's request. Is moving it to an ordinary tab acceptable?
2. Should a second person's photos join "Everyone" by default? I suggest asking each time.
3. May the app start with Windows by default? I suggest asking at first run.
4. Is the Family tab on phones in this release? I suggest the next one.
5. Can engineering build number matching safely now, or do we ship with the typed code first?
