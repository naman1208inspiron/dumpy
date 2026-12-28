# Technical feasibility: iPhone, automatic backup, connection, household, distribution

Checked 24 December 2026. **[Inference]** marks my reasoning. **[Device]** marks what only a real phone can prove.

## Conclusions

1. **iPhone now: the cable, started automatically when the phone is plugged in.** It is the only route already built that asks Windows for the files as the phone stores them. No route available today gives dependable, hands-off iPhone backup over Wi-Fi. Do not advertise it.
2. **iPhone later: a native App Store app.** It cannot be offered from GitHub like an APK. Even then, Apple decides when background uploads run.
3. **Android automatic backup is feasible.** The laptop owns the schedule and does the copying. The phone stays reachable and signals new photos. Promise "daily at 21:00, or as soon as both devices are awake and on the same Wi-Fi", never "exactly at 21:00".
4. **Schedules must leave the window.** Today the timer lives in the interface (`src/ui/main.jsx`, lines 77-80) and closing the window quits the app (`src/main/main.js`, line 275).
5. **Phones can view the laptop's library without opening the firewall**, over a connection the laptop already holds.
6. **Android verification does not block APK downloads today.** It expands to all apps worldwide in 2027, with no month published. Register before a public launch.
7. **Unsigned Windows installers will be warned about, and may be blocked by Smart App Control.** Azure signing is closed to individuals in India. The free signed route is an MSIX package in the Microsoft Store.

## iPhone routes

| Route | Automatic | Originals | Deletes from phone | Cost | Effort | Reliability | Can we build and test it today? |
|---|---|---|---|---|---|---|---|
| (a) Native app | Partly; iOS chooses the time | Yes | Yes, with Apple's prompt | 99 USD a year, plus Mac or cloud build | High | Medium | No: no account, no Mac |
| (b) Shortcuts | Yes, by time, Wi-Fi or charger | Unproven | Do not offer | Free | Medium | Low to unknown | Laptop half only |
| (c) Safari page | No | Not guaranteed | No | Free | Low to medium | Medium for small batches | Page yes; iPhone behaviour no |
| (d) Wi-Fi through Apple's device protocols | Possible | Yes [Inference] | Do not attempt | Free | High | Unknown; private protocol | Only with an iPhone |
| (e) Cable | Yes, on plug-in, once added | Yes, with Keep Originals | Built; confirm on a device | Free | Low | Best available | Code yes; needs an iPhone to confirm |

**Hidden cost of (b) and (c):** the iPhone must connect *in* to the laptop. Windows blocks that unless an [inbound rule](https://learn.microsoft.com/windows/security/operating-system-security/network-security/windows-firewall/rules) exists. The current per-user installer cannot add one without an administrator prompt. [Inference]

## 1. iPhone in detail

**(a) Native app**
- Membership costs [99 USD a year](https://developer.apple.com/programs/enroll/). A free account is for your own devices, and its profiles [expire after 7 days](https://developer.apple.com/support/compare-memberships).
- TestFlight allows [10,000 external testers](https://developer.apple.com/testflight/), after Apple reviews the first build.
- Distribution outside the App Store exists only in the [EU, Japan and Brazil](https://support.apple.com/118110), and still needs Apple's notarization. A GitHub download is therefore not an option for iPhone users in India.
- Cloud builds can replace a Mac for compiling. Standard GitHub runners are [free for public repositories](https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions); private macOS builds cost [0.062 USD a minute](https://docs.github.com/en/billing/reference/actions-runner-pricing). A real iPhone is still essential.
- iOS 26.1 added a [background photo upload extension](https://developer.apple.com/documentation/photokit/uploading-asset-resources-in-the-background.md), replaced by a new version in iOS 27. The system schedules it by network, power and activity, and it does not run in the Simulator.
- It fits us poorly. The server address must be fixed inside the app, which an [Immich contributor](https://github.com/immich-app/immich/discussions/23245) called a blocker for self-hosted servers. A fixed `.local` name might work, but that is unproven.
- One developer reports it [never runs while iCloud Photos is on](https://developer.apple.com/forums/thread/822256). I saw this only in search summaries and found no Apple reply.
- Without that extension, Apple's engineers say background work [cannot be guaranteed](https://developer.apple.com/forums/thread/807754).

**(b) Shortcuts**
- Apple lists Time of Day, Wi-Fi and Charger among triggers that can [run without asking](https://support.apple.com/guide/shortcuts/apdfbdbd7123/ios), with a setting to allow running while locked.
- Apple's [iOS 27 list](https://support.apple.com/en-us/149045) adds a screenshot trigger, not a "photo added" one. One [GitHub project](https://github.com/rsamineedi/myphotobkp) claims a "Photo Added" trigger; I could not confirm it.
- "Get Contents of URL" can [send a file or form](https://support.apple.com/guide/shortcuts/request-your-first-api-apd58d46713f/ios).
- I found no Apple statement on HEIC preservation, Live Photo video, metadata or size limits. A [comparable project](https://github.com/Wise-Banana/HomeCloud) converts photos to JPEG first. [Device]
- Connecting to a local address needs [local network permission](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy.md).
- Our self-signed certificate will probably be refused; a [developer question](https://developer.apple.com/forums/thread/731834) on this has no clear answer. Plain HTTP would expose photos and the access key on the network.
- Sharing is by [iCloud link or file](https://support.apple.com/guide/shortcuts/apdf01f8c054/ios). Automations sync to other devices [switched off](https://support.apple.com/guide/shortcuts/apd690170742/ios), so each person must enable theirs.

**(c) Safari page**
- Safari does not need the local network permission ([Apple](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy.md)).
- WebKit once converted every HEIC to JPEG on iOS; that was [fixed in March 2024](https://bugs.webkit.org/show_bug.cgi?id=267277). A related conversion bug was [fixed in January 2026](https://bugs.webkit.org/show_bug.cgi?id=303803). There was also a report of [lost EXIF data](https://lists.webkit.org/pipermail/webkit-unassigned/2022-December/1075175.html).
- The picker has its own format choice, and developers found [no documented way](https://developer.apple.com/forums/thread/743037) for a page to force originals.
- Expect the Live Photo video to be missing, names or dates to change, and large uploads to stop when the screen locks. [Inference, Device]
- Call it "Send photos from iPhone", not backup. Never let these copies unlock deleting from the phone.

**(d) Apple's device protocols over Wi-Fi**
- It is possible in principle: the commercial app iMazing reads the photo library [over Wi-Fi after pairing](https://imazing.com/iphone-photos-transfer).
- [pymobiledevice3](https://github.com/doronz88/pymobiledevice3) runs on Windows but is GPL-3.0, which is awkward for a closed product. [libimobiledevice](https://github.com/libimobiledevice/libimobiledevice) is LGPL-2.1. The [idevice](https://docs.rs/crate/idevice/latest/source/README.md) library is MIT but describes itself as research stage.
- I found no proof that any of these reads the camera roll over Wi-Fi on Windows with iOS 26 or 27.
- Worth a two-day experiment once an iPhone is available, before paying Apple.

**(e) Cable**
- With iCloud Photos on, originals must be [downloaded to the iPhone first](https://support.apple.com/en-us/ht201302).
- Confirm deletion with iCloud Photos on and off. Deleting an iCloud photo [removes it from every device](https://support.apple.com/guide/icloud-windows/icw5c1e2d1a7/). The app must say so first.

## 2. Automatic backup

**Who starts it: the laptop.** It has the storage, the index and the outgoing connection.

**Laptop design**
- Move scheduling into the main process, with settings per phone: when new photos appear, every few hours, daily, weekly, plus "only while charging".
- Store the last success. A backup is due when the latest scheduled moment is later than that. Check at start, every minute, when a phone appears, and on Electron's [resume, unlock and mains-power events](https://www.electronjs.org/docs/latest/api/power-monitor).
- Queue phones. Today a second job fails with `BUSY`.
- Keep a tray icon. The close button should hide the window and say so once.
- Start with Windows through [setLoginItemSettings](https://www.electronjs.org/docs/latest/api/app). Register only the installed app, and pass the same arguments when reading the setting back. `openAsHidden` was removed in Electron 45, so use our own `--hidden` argument. In a Store package this call [reportedly fails](https://www.github.com/electron/electron/issues/42016); a [startup task](https://www.electron.build/docs/msix/) is needed instead.

**When the laptop sleeps**
- Modern Standby [suspends all desktop apps](https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/prepare-software-for-modern-standby). The development laptop supports only this sleep type (`powercfg`).
- The same page says an app's request to stay awake holds indefinitely on mains power, but at most five minutes on battery. The app already makes this request while copying, so recommend "plugged in overnight".
- Do not promise to wake the laptop. Since Windows 11 24H2, most wake sources are [disabled after heavy battery drain](https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/modern-standby-wake-sources).

**Phone design**
- Keep the `connectedDevice` service. The [documented time limit](https://developer.android.com/about/versions/15/behavior-changes-15) of six hours applies to `dataSync` and `mediaProcessing`, not to this type.
- Restart after reboot. `connectedDevice` is not among the types [barred from starting at boot](https://developer.android.com/about/versions/15/behavior-changes-15#fgs-boot-completed). Add receivers for boot and app update; the manifest has neither.
- Doze [suspends network access and ignores wake locks](https://developer.android.com/training/monitoring-device-state/doze-standby), but an app the user exempts may use both. Exemption also [allows background service starts](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start). Make it a setup step, not a hint.
- Samsung, Xiaomi and Oppo add their own limits, such as [autostart being off](https://dontkillmyapp.com/). Show brand-specific steps, and display "last seen" on the laptop so silence is visible. [Device]
- Notice new photos with a `ContentObserver` while the service runs, then ask [`getGeneration()`](https://developer.android.com/training/data-storage/shared/media#detect-updates-media-files) what changed. Do a full scan if the media store version changed. This replaces listing the whole phone each time.
- A [photo-triggered job](https://developer.android.com/reference/android/app/job/JobInfo.Builder#addTriggerContentUri(android.app.job.JobInfo.TriggerContentUri)) can revive a killed service, but it does not survive reboot on all versions.
- Exact alarms are unnecessary, and are [denied by default](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms) on Android 14 and later.
- Replace the laptop's check every 8 seconds with one waiting request answered when something changes. The phone must send a small sign of life meanwhile, because the laptop drops a request that is silent for 20 seconds.

**Home Wi-Fi.** Reading the network name needs [location permission](https://developer.android.com/reference/android/net/wifi/WifiInfo); without it Android returns "unknown". Do not ask. Home is wherever the paired laptop finds the phone with the correct certificate.

**Target version.** Stay at or below 36 for now. Targeting 37 [blocks local network traffic](https://developer.android.com/privacy-and-security/local-network-permission), including incoming connections, until the user grants a new permission.

## 3. Easier connection

- **Pairing QR, shown by the laptop.** It carries a long one-time secret. The phone scans it and accepts that secret in place of the 8-character code; the laptop then finds the phone and runs the existing pairing. No incoming connection is needed. [Inference: design]
- **Scanner.** [ZXing core](https://github.com/zxing/zxing) is Java, Apache-2.0 and free of Google services, but in maintenance mode. It needs camera permission and a small preview screen. Letting the phone's own camera open an app link avoids the permission, but behaviour varies by brand and another app could claim the link. [Inference] Keep the typed code as fallback.
- **Download QR.** A second code opens the GitHub release page. The laptop cannot serve the APK itself without the firewall rule.
- **Discovery.** Have the phone announce itself through [NsdManager](https://developer.android.com/develop/connectivity/wifi/use-nsd), under a random name rather than a person's. Replies may be blocked on a Public Windows network, so keep the port sweep as fallback. [Unproven]
- **Bug to fix:** a lost phone is searched for only on the network prefix where it was last seen (`main.js`, line 69). After a new router or a hotspot, it is never found automatically. Remember an address per network.
- **Guest Wi-Fi** that isolates devices cannot be worked around locally. Detect the failure and offer the hotspot or cable.
- **Phone hotspot.** Try the laptop's default gateway first, since that is the phone. Transfers stay local, but the laptop's other traffic may use mobile data. [Inference, Device]

## 4. Household

**Several phones:** feasible. The database has profiles, but `library.js` line 31 fixes the profile to 1, and pairings do not record a person. Each pairing needs an owner.

**Viewing the library from a phone:** feasible without a firewall change.
1. The laptop keeps one waiting request open to each phone.
2. The phone answers with what its screen needs, for example "thumbnail 123".
3. The laptop sends the result as a new outgoing request.

Three changes are needed: a separate connection so viewing never competes with copying, streamed uploads (the phone's server refuses bodies over 1 MB), and a small cache. It works only while the laptop is awake, the app is running and both share a network. Say this on the phone screen.

**Privacy**
- Default to private. Each person chooses to share everything, chosen albums, or nothing.
- The laptop must decide access from the pairing token, never from a name the phone sends.
- One member must not be able to delete from another's phone or library.
- Be honest: anyone using the same Windows account can open the files in the library folder. App profiles are not a barrier there.
- Duplicate checks are per person. Keep them so; a cross-person "already backed up" would reveal what others have.

## 5. Deleting

[MANAGE_MEDIA](https://developer.android.com/training/data-storage/shared/media#media-management-permission) lets an app delete without a prompt each time, on Android 12 and later, after the user enables it in system settings. The documentation states no exception for sideloaded apps. [Device]

**Do not use it.** Android's prompt is the only consent that does not depend on the laptop. Without it, a stolen token or a bug could empty a phone silently.

Offer Android's [trash request](https://developer.android.com/training/data-storage/shared/media#manage-groups-files) as the safer default. It is recoverable for a limited time, but space may not be freed until the trash is emptied. [Inference] Never delete as part of an automatic schedule.

## 6. Distribution

**Windows**

| Option | Price | Open to an individual in India? | Effect |
|---|---|---|---|
| Unsigned on GitHub | Free | Yes | Warning; reputation [restarts with every version](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) |
| Azure Artifact Signing | About 9.99 USD a month | [No: US and Canada only](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) | Reputation builds over time |
| Standard certificate | [150-300 USD a year](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options); Certum cloud [from 209 EUR](https://shop.certum.eu/code-signing.html) | Yes, after identity checks | Same as above |
| Certum open source | [49 EUR](https://shop.certum.eu/code-signing.html) | Likely; confirm terms before selling | Same as above |
| SignPath Foundation | Free | Open source only, [no commercial dual licence](https://signpath.org/terms.html) | Publisher shown is SignPath |
| Microsoft Store, MSIX | [Free](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options) | Yes, worldwide | No warning |

- Extended validation certificates [no longer skip the warning](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation).
- Smart App Control can [block unsigned files outright](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation).
- The Store does [not sign ordinary EXE installers](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options). electron-builder's [MSIX support is beta](https://www.electron.build/docs/msix/); the USB helper, tray and startup need testing inside it.
- [winget policies](https://learn.microsoft.com/en-us/windows/package-manager/package/windows-package-manager-policies) state no signing rule, but winget is not a substitute for signing. [Inference]
- [electron-updater](https://www.electron.build/docs/features/auto-update) supports GitHub Releases with the current installer type and checks the publisher only when one is set. Until signed, show "new version available" with a link rather than installing silently.
- The last built installer (0.1.0) is 122 MB.

**Android verification**
- Since [30 September 2026](https://developer.android.com/developer-verification) checks apply in Brazil, Indonesia, Singapore and Thailand, for seven named app stores.
- Google's FAQ says sideloaded apps are [not covered yet](https://developer.android.com/developer-verification/guides/faq). Its limited-distribution page is worded more broadly for those four countries, so treat them as a risk.
- In **2027** it expands to [all apps on certified devices worldwide](https://developer.android.com/developer-verification/guides). No month is given, and India is not named separately.
- Afterwards an unregistered app needs a computer install, or a one-time [advanced flow](https://developer.android.com/developer-verification/guides/faq) with developer mode, a restart and a one-day wait. Updates fail too.

| Account | Cost | Identity | Limit |
|---|---|---|---|
| [Limited](https://developer.android.com/developer-verification/guides/limited-distribution) | Free | No government ID | 50 authorised devices, no commercial intent |
| [Full](https://developer.android.com/developer-verification/guides/full-distribution) | [25 USD](https://developer.android.com/developer-verification/guides/faq) | Photo ID and proof of address | None |

**The owner must** open a full account, register `app.photovault.phone` with the signing key's fingerprint, and back up `phone-app/signing`. [A lost key cannot be registered](https://developer.android.com/developer-verification/guides/faq).

**Play Protect** may ask to [scan an unknown app](https://developers.google.com/android/play-protect/warning-dev-guidance) at install. Its automatic block covers SMS, notification-listener and accessibility permissions; our manifest has none.

**Google Play, if wanted later:** new apps must [target Android 16](https://support.google.com/googleplay/android-developer/answer/11926878). Broad photo access needs a [declaration](https://support.google.com/googleplay/android-developer/answer/14115180), and that page does not name backup as an approved use. The [service type needs a video](https://support.google.com/googleplay/android-developer/answer/13392821).

## What needs a real device

- Android: pairing and copying at all; surviving a night with the screen off on Samsung, Xiaomi and Oppo; restart after reboot; hotspot; QR scanning.
- iPhone: originals and deletion by cable, with iCloud Photos on and off; everything about Shortcuts, Safari and Wi-Fi access.
- Windows: closing the lid during a copy on mains and on battery; the unsigned installer on a clean PC with Smart App Control on; startup from the installed app.

**First test to run:** the existing Android app on one real phone, overnight. The headline feature depends on it.
