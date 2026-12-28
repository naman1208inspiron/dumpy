# Photo Vault plan: release 0.4.0

24 December 2026. Where this differs from `docs/research`, this plan wins. **[Phone]** means only a real phone can prove it.

## 1. The product

Photo Vault copies the photos on a household's phones to one Windows laptop and checks each copy: Android by itself over home Wi-Fi, iPhone by cable. Then it clears the phone, removing only what the laptop has been checked to hold.

**For:** people with a full phone and a roomy Windows laptop, especially couples and families.

**Selling line:** "Free up your phone. Every photo is checked on your laptop before it is removed from your phone."

Beside every cleanup: "Your laptop will then hold the only copy. Add an external drive." Never claim "never lose a photo" or "first".

## 2. Decisions

| Question | Decision | Why |
|---|---|---|
| Laptop tabs | **Backup, Free up space**, gap, **Photos, Albums**, then **Settings** at the bottom | Eight become five; both main jobs come first |
| Phone tabs | **Backup, Free up space, Settings** | Phones already have a gallery |
| Opening screen | Backup, on both | It answers "am I safe?" |
| Yellow "Clean phone" button (designer Q1) | Becomes the second tab, plus "Free up 12.4 GB" in the Backup header | Cleaning stays on the first screen |
| Yellow button | "Back up now" while files wait, "Free up" once all are safe | One clear next step |
| Second person in "Everyone" (Q2) | Hidden until they answer on their own phone; nothing preselected | Their photos, their choice |
| Start with Windows (Q3) | Ask at first run | Needed, but it is their laptop |
| Family tab on phones (Q4) | Next, not now | Section 4 |
| Pairing (Q5) | Keep the typed 8-character code; remove the work around it | Safe number matching also needs typing, plus new security code |
| Schedule | New photos (recommended), hours, daily, weekly or manual; "around 9 pm" | Exact times cannot be promised |
| Phone deletion | Never on a schedule. Over Wi-Fi Android always asks; by cable the laptop asks, as today | Wi-Fi consent cannot be faked by the laptop |
| iPhone wording | "iPhone backs up by cable for now. Plug it in, unlock it and tap Trust." | No dependable hands-off Wi-Fi route today |
| Licence | Recommend GPL-3.0 over MIT; the owner confirms before publishing | Distributed forks must share source |
| Updates | A "See new versions" link; no automatic check | Keeps "offline" true |

Household question: "Show your photos with everyone's on Home laptop? **Yes, together** / **No, only under my name**. Either way, anyone who uses this laptop can open them."

## 3. Release 0.4.0, in build order

Existing tests stay green; the cable scan code does not change. If time runs out, cut item 7, then item 5's "cut first" list, never a safety check.

### 1. People, and a safe library upgrade
Each person has a name and colour; each phone belongs to one person.
- A 0.3.0 library opens with all photos, albums and favourites, owned by the first person. `library.db` is copied before the upgrade.
- Each job fixes its person at the start; switching person mid-copy misfiles nothing.
- Two stand-in phones with the same photo give each person one copy; repeating adds none. One phone by cable and Wi-Fi maps to one person.
- Second copy, library check, totals and trash cover **every** person, not only profile 1 as today.
- Trash expiry skips anything whose phone copy is gone.

### 2. Backup with the window closed
Scheduling moves from `main.jsx` to the main process, using `schedule.js` and one job queue.
- Closing hides the window to the tray and says so once. Tray: Open, Back up now, Pause, Quit.
- With the window closed, a new stand-in file reaches the library, checked. Reopening shows live progress.
- A missed time runs once when both devices return; recheck at start, wake and unlock.
- Two phones due together run in turn. A cable job delays a scheduled one, never drops it.
- Success means finished, nothing failed, scan complete. `import()` can return normally after an interruption, so check its result.
- After an incomplete run, retry after 5, 15 and 60 minutes, then hourly, so one unreadable file cannot cause endless scanning.
- Missing library drive: create nothing, stay due, tell the person. Full disk: stop and say so.
- Only the installed app starts with Windows, hidden, and only after a yes.

### 3. The two apps talk
The laptop holds one waiting request (`/wait`) on its own connection and sends the phone a small status.
- Handle `/wait` before `work(1)`, or the phone stays awake showing "Sending". Heartbeat: 25 seconds.
- The phone receives last good backup, waiting count, schedule and checked amounts.
- It may send only "back up now", a schedule, the sharing answer, or "free up" with one of four rules. The laptop identifies it by pairing token, picks files itself and rechecks them. A test shows that file lists, paths, counts and other phones' ids are ignored.
- "Free up" is refused while the laptop is away or busy, never saved for later.
- A photo change is a hint: always scan fully, at most every 10 minutes, at least daily.
- A 0.3.0 phone app still copies; the laptop says "Update the app on the phone".
- Restart after reboot, noticing new photos, overnight running: **[Phone]**.

### 4. Connecting in under a minute
- **Add a phone** searches by itself and shows "Found Asha's phone". The cursor is in the code box, pasting works, and the eighth character connects.
- Then: whose phone, and how often (new photos preselected). The sharing question appears on both phones once a second person exists.
- A paired phone is found after a router or hotspot change (`main.js` line 69).
- No phone after 30 seconds: suggest checking same Wi-Fi, app open, guest network.
- The download QR waits for a real release address; "Show the app file" stays until then.

### 5. Laptop redesign
Use the design report's colours, type and spacing.
- Favourites and Trash move into Albums, "On this day" into Photos. Photos gets Everyone and per-person filters.
- Backup has one row per phone: owner, status, last backup, schedule. After 3 days without one (9 for weekly), it moves up with "See how to fix"; after 7, one Windows notification.
- An "only copy" warning on Backup links to Second copy.
- **Signature animation:** a photo arrives as a blue print and gains colour only when its check passes.
- Text contrast at least 4.5:1 in both themes. No glossy buttons; messages never cover the header. Reduce motion works.
- 50,000 photos scroll smoothly.
- Every tab, light and dark, fits the smallest window.
- **Cut first:** brushed edge, devices-join, space-opens.

### 6. Phone redesign
- Backup: "Everything is safe on Home laptop", last time, waiting count, "Back up now", schedule.
- Free up space: "What to free up: Older than 30 days, Change" opens four choices with amounts: older than, last months, bigger than, everything. Only checked copies count.
- Settings: whose phone, laptops, sharing, screen-off running, notifications, turn off.
- Ask for photos first; notifications and battery later.
- Update views, never rebuild them.
- Laptop check: the APK builds with the existing key and a higher version, and core tests pass. **Nobody can see these screens before a real phone: [Phone].**

### 7. Back up when plugged in (cable phones, iPhone)
- One switch per phone, off by default, starts the existing scan and copy once per connection. Proven with a stand-in device; iPhone: **[Phone]**.

### 8. Files ready to publish
- `Photo-Vault-Setup-0.4.0.exe` and `Photo-Vault-0.4.0.apk`; report sizes (last installer: 122 MB).
- The app installs, runs, and uninstalls without touching the library.
- `.gitignore` excludes `phone-app/signing`, `sample`, libraries, logs and releases. **The signing key and password are in that first folder.**
- README updated with installation warnings.

## 4. Not in this release

| Item | Why | Do it when |
|---|---|---|
| Laptop photos on phones | Large; works only at home | Two phones back up reliably for two weeks |
| iPhone app | 99 USD a year; iOS decides when it runs | People ask and the owner agrees to pay |
| iPhone Shortcuts or Safari upload | Originals not guaranteed; needs a firewall opening | An iPhone is available for a trial |
| Restore to a phone; automatic second copy | Need their own safety work; a manual second copy exists | Next release |
| QR pairing | Needs a scanner and camera permission | Testers struggle with the code |
| Stores, automatic updates | Need accounts and signing | Section 6 is done |

## 5. Risks to people's photos

| Risk | Rule |
|---|---|
| The laptop holds the only copy, then breaks | Warn before cleaning, and until a second copy exists |
| A failed backup looks successful | Strict success test; show the last **good** backup |
| A damaged laptop copy | Recheck it immediately before deleting; over Wi-Fi, recheck the phone's file too |
| Phone deletions reach the laptop | Never |
| Removed photos return, or a last copy expires | Automatic backup never restores; expiry skips last copies |
| Photos filed under the wrong person | Person fixed per job; phone known by its pairing |
| A stolen Wi-Fi key or bug empties a phone | Android asks every time |
| The upgrade damages the index | Copy first; undo on failure |
| The library drive is unplugged | Never start an empty library |
| iPhone deletion with iCloud Photos on | Warn that it removes the photo from every device |

## 6. What only the owner can do, in order

1. **Copy `phone-app/signing` to two safe places today.** Without it, installed apps cannot be updated.
2. **Test one Android phone:** pair, copy, leave overnight with the screen off, reboot, then delete five unimportant photos.
3. Test a second phone, then iPhone.
4. Confirm the licence, and check that the name "Photo Vault" is free to use (unchecked).
5. Create the GitHub repository and publish. Windows will warn about unsigned files and may block them.
6. Open a full Android developer account (25 USD, photo ID, proof of address) before the 2027 worldwide rollout.
7. Later: Microsoft Store (free) and Google Play (12 testers for 14 days).

## 7. Selling

- **Does it exist?** Yes. PhotoSync, Home Disks and others do Wi-Fi backup to a PC. Google's November 2026 notes list automatic Android-to-Windows backup in Quick Share. Press reports, not Google, say it needs one Google account and may not support Samsung phones. **Automatic Wi-Fi backup alone is not unique.**
- **What is ours?** The combination: checked backup, safe cleaning and a household gallery, with no server. We found nobody doing all of it well; that is judgement, not fact.
- **A good idea to sell?** Yes as a small product, no as a full Google Photos replacement: it is one copy, reachable only at home. About 7 to 9% of Indian households own a computer; expect side income.
- **How?** Free and open source now, nothing locked. Later, charge once for signed, self-updating store versions, as DAVx5 does.
- **Price to test:** ₹199 in India, 6.49 USD elsewhere. A guess based on Home Disks and DAVx5.
- **Channels:** GitHub for testers, then both stores. "Phone storage full" videos in Hindi and English, for Samsung-and-Windows homes first (a guess).
- **More features, in order:** automatic second copy, restore, photos on both phones, WhatsApp rules, Hindi.

**Before charging:** no lost photos in 25 homes over 30 days; 95% of possible days backed up unattended on Samsung, Xiaomi, vivo and OPPO; restore works; privacy policy, refund terms and support address exist.

## 8. The discussion

All answered.

- **Designer:** why is cleaning only a tab, and where are the owner's choices on the phone? *Changed:* "Free up" joins the header; the phone gets four choices. They wanted sharing preselected, the technical researcher private. I chose neither: hidden until answered.
- **Technical researcher:** could number matching connect a stranger's laptop? *Changed:* the typed code stays. They also found the likeliest failures, interruptions recorded as success and misfiled photos; both are now tests.
- **Market researcher:** how does a paid tier fit open source, and is "without losing a photo" honest? *Changed:* the ₹399 tier and that phrase are gone. Home Disks' US price is 2.99 USD on Google Play, 9.99 USD on its site.
