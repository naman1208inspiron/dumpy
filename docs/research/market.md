# Market research: phone photo backup to your own laptop

Checked 24 December 2026. Linked claims are sourced; **(inference)** marks my own judgement. "Unverified" means I looked and could not confirm.

## Conclusions

1. **The claimed USP is not unique.** Automatic Wi-Fi backup from phone to your own PC is sold by PhotoSync, Photo Transfer, TonfotosSync, Home Disks and PhotoHome. Google's November 2026 release notes also list it as a free Quick Share feature ([Engadget](https://www.engadget.com/2342106/android-quick-share-auto-backup-photos-windows/)). Build it because it is expected, but do not advertise it as a first.
2. **The closest rival is nearly the same product.** Home Disks (made in India) has QR pairing, automatic home Wi-Fi backup, per-file checks, no account, and a one-time Pro at $9.99 or ₹199. Google Play shows only "10+" downloads ([Play](https://play.google.com/store/apps/details?id=com.asldigitalsolutions.homedisks), [site](https://homedisks.com/)). The idea is easy to copy; being found and trusted is the hard part (inference).
3. **The usable gap is a combination:** backup that proves itself, *then* safe phone cleanup, *then* a pleasant shared gallery on an ordinary Windows laptop, with no server to run. I found no product doing all of that well for non-technical people. Every single part exists somewhere.
4. **Best first customers: Samsung phone + Windows laptop households** (inference). Text found in Google's app in October 2026 says Samsung phones and PCs "aren't currently supported" ([Android Authority](https://www.androidauthority.com/quick-share-automatic-pc-backup-3729354/)). Samsung Gallery also stopped syncing to OneDrive on 30 September 2026 ([Microsoft](https://support.microsoft.com/en-us/onedrive/changes-to-samsung-gallery-sync-and-onedrive)). Samsung led India in Q3 2026 with 17% ([Counterpoint](https://www.counterpointresearch.com/en/insights/india-smartphone-market-slumps-20-yoy-in-q3-sub-inr-20000-shipments-nearly-halve)). This window can close at any time.
5. **Sell it as a small one-time purchase, not a subscription.** Suggested: ₹399 in India, $14.99 elsewhere, per household. Expect side income, not a salary (inference).
6. **Do not charge yet.** Unattended backup must first work for weeks on real Samsung, Xiaomi, vivo and OPPO phones, and the app must push users towards a second copy.
7. **GitHub-only distribution will not reach ordinary users.** From 2027, APKs from unregistered developers face a 24-hour unlock process. Register, and use Google Play and the Microsoft Store.

## Comparison

"Cleanup" means deleting phone copies after confirming the backup. "?" means unverified.

| Product | Automatic to own PC? | Easy setup? | Cleanup | Household | Price |
|---|---|---|---|---|---|
| **Google Quick Share** | Yes, reported daily | Likely | Not reported | Reported to need the same Google account | Free |
| **Home Disks** | Yes | Yes, QR | Tells you when it is safe; in-app deletion ? | Pro | Free; ₹199 / $9.99 once |
| **PhotoHome** | Yes, 30-day trial | Yes, QR | Not listed | ? | ₹340 / $2.99 once |
| **TonfotosSync + Tonfotos** | Yes | Yes, QR | Not listed | Many phones, one archive | Free; $59, or $159 for 5 |
| **PhotoSync** | Yes, paid | Medium | Not checked on Android | No shared library found | Android items ₹65-2,050 |
| **Photo Transfer** | Yes, PRO+ | Medium | "Download & Delete" | ? | Items ₹450-5,500 |
| **Immich** | Yes, own server | No, Docker | Yes, strong | Yes | Free; optional key |
| **Synology Photos** | To a NAS | Medium | Yes, strong | Yes | NAS from about ₹18,000 |
| **Syncthing** | Yes | No | No; deletions can spread | No gallery | Free |
| **Resilio Sync** | Yes | Medium | Clears synced files | No gallery | Free, personal use |
| **FolderSync** | Yes, via network share | No | ? | No | Items ₹550-820 |
| **Nextcloud** | Yes, own server | No | ? | Yes | Self-hosted; price not checked |
| **Mylio Photos** | Syncs devices | Medium | ? | Duo/Family plans withdrawn | $25/month or $240/year |
| **iMazing** | iPhone, scheduled Wi-Fi | Medium | ? | No | Annual; price ? |
| **Google Photos** | No, cloud | Very easy | Yes | ? | See prices below |
| **iCloud** | No, cloud | Very easy (Apple) | ? | ? | See prices below |
| **Ente** | No, encrypted cloud | Easy | ? | 5 members, private spaces | 10 GB free; 200 GB $4.99/month |
| **OneDrive** | Cloud | Easy | ? | ? | 5 GB free; India price ? |
| **Phone Link** | No, viewer only | Easy | No | No | Free |
| **Amazon Photos** | Cloud | Easy | ? | ? | Prime benefit; India ? |
| **LocalSend** | Manual sending; automation ? | Easy | No (inference) | No | Free |

## Details and complaints

**Quick Share: the largest threat.** Reports describe a daily copy when both devices are on, nearby, on the same Wi-Fi and signed in to the same Google account. Files go to the Downloads folder by default ([Android Police](https://www.androidpolice.com/quick-share-pc-photo-backup/)). Much of this comes from app-code analysis. Rollout is gradual, and I found no hands-on test or official setup page. Google's notes do not mention the Samsung exclusion. As described, it is only a pipe: no gallery, no verified cleanup. A same-account rule would also suit couples badly (inference).

**Direct matches**
- **PhotoHome:** 10+ downloads. Its listing admits that PC transfers use unencrypted HTTP ([Play](https://play.google.com/store/apps/details?id=kr.ai.aaa.photohome)). Encrypt ours and say so.
- **TonfotosSync:** 1K+ downloads ([Play](https://play.google.com/store/apps/details?id=com.tonfotos.tonfotossync)). The strongest overlap on the gallery side: faces, timeline, map, unlimited phones, and backup away from home ([site](https://tonfotossync.com/), [prices](https://tonfotos.com/buy/)).
- **VaultDrive:** backs up to USB drives. Its paid tier removes only items that exactly match the copy, which is our safety promise. Items cost ₹890-4,350 ([Play](https://play.google.com/store/apps/details?id=com.coticsy.vaultdrive)). Evidence that verified cleanup can be a paid feature, though not of how many buy.

**Established tools**
- **PhotoSync:** 1M+ downloads, 4.4 stars. Triggers include a chosen Wi-Fi, a schedule, charging and each new photo ([Play](https://play.google.com/store/apps/details?id=com.touchbyte.photosync)). On iOS, Premium is $6.49/year or $24.99 lifetime ([App Store](https://apps.apple.com/us/app/photosync-transfer-photos/id415850124)).
- **Photo Transfer:** 1M+ downloads, 3.5 stars. Recent reviews report hangs, and crashes on large folders ([Play](https://play.google.com/store/apps/details?id=com.phototransfer)).
- **FolderSync:** 1M+ downloads. A November 2026 reviewer found nothing backed up three days after scheduling ([Play](https://play.google.com/store/apps/details?id=dk.tacit.android.foldersync.lite)).
- **Immich:** the benchmark for cleanup. It has a cutoff date, keeps favourites, and keeps WhatsApp albums by default ([v2.5](https://immich.app/blog/v2.5.0-release)). It "strongly discourages" non-Linux systems ([docs](https://docs.immich.app/install/requirements)). Users on Pixel, Galaxy and Redmi reported background uploads stopping, some into November 2026 ([issue](https://github.com/immich-app/immich/issues/26115)).
- **Synology:** cleanup filters by time, size and folder ([help](https://kb.synology.com/en-ph/DSM/help/SynologyPhotos/Android?version=7)), but needs hardware ([example, ₹17,999 without drives](https://fgtechstore.com/product/synology-ds223j-nas/)).
- **Syncthing:** the official Android app is discontinued; a community fork is maintained ([discussion](https://github.com/chenxiaolong/BasicSync/issues/1), [F-Droid](https://f-droid.org/en/packages/com.github.catfriend1.syncthingfork)). In a 2018 thread, a user cleared the phone with Google Photos and then found the PC copies gone too ([forum](https://forum.syncthing.net/t/backed-up-photos-getting-deleted-by-syncthing-after-deletion-by-google-photos/12573)). Our copies must never follow phone deletions.
- **Resilio:** version 3 is free for non-commercial use ([Resilio](https://resilio.com/sync/register)). A 2020 store review calls Windows setup confusing ([Play](https://play.google.com/store/apps/details?id=com.resilio.sync)).
- **Mylio:** individual plans start at $240/year, and Duo and Family plans are no longer sold ([Mylio](https://support.mylio.com/how-much-does-mylio-photos-cost), 1 December 2026). That leaves an opening for households.
- **Nextcloud:** Google Play permission rules forced it to limit uploads ([Nextcloud](https://nextcloud.com/blog/nextcloud-android-file-upload-issue-google/)). Reports conflict on whether this was reversed.
- **Phone Link:** shows recent images only (a 2,000 cap, announced in 2020), not videos ([Microsoft](https://support.microsoft.com/en-us/windows/apps/phonelink/troubleshooting-photos-in-the-phone-link)).

## Demand and money

| Cloud plan | India, monthly | US, monthly |
|---|---|---|
| Google 30 GB | ₹59 | not offered |
| Google 100 GB | ₹130 | $1.99* |
| Google 2 TB | ₹650* | $9.99* |
| iCloud 50 GB | ₹75 | $0.99 |
| iCloud 200 GB | ₹219 | $2.99 |
| iCloud 2 TB | ₹749 | $9.99 |

Sources: [Google One](https://one.google.com/about/plans?gl=IN&hl=en), [Apple](https://support.apple.com/en-us/108047). *Press reports only ([Digit](https://www.digit.in/news/general/google-ai-plus-now-offers-400gb-storage-at-the-same-price-here-is-how-it-works.html), [9to5Google](https://9to5google.com/2026/06/08/google-ai-plus-price-drop/)).

**For demand**
- Google confirmed testing 5 GB instead of 15 GB for some new accounts without a phone number ([Tom's Hardware](https://www.tomshardware.com/software/cloud-storage/google-floats-reduced-initial-5gb-free-cloud-storage-limit-users-claim-15gb-to-require-extra-security-measures-company-confirms-it-is-testing-a-new-storage-policy-for-new-accounts)).
- In a US-focused survey, 55% paid for extra phone storage ([All About Cookies](https://allaboutcookies.org/cloud-storage-statistics)).
- An older SanDisk survey (2018) found 62% of Indian users ran out of space every three months ([TechRadar](https://www.techradar.com/news/limited-storage-on-phone-hinders-fewer-indian-users-in-2018)).

**Against demand**
- **Only about 7-9% of Indian households own a computer**, or roughly one in five in Delhi and Kerala ([Data For India](https://www.dataforindia.com/computers/)). "People have free laptop storage" is true only for an urban, educated minority.
- ₹130 a month is cheap, and it includes off-site safety that we cannot match.

I found no recent Indian data on willingness to pay. Test it; do not assume it.

## Recommendation on selling

**Is it a good idea?** Yes as a focused, low-cost product. No as "a Google Photos replacement": the laptop is a single copy and is unreachable from outside the home. Suggested promise: *"Free up your phone without losing a photo. Every picture is checked on your laptop before anything is deleted."*

**Customers, in order:** Samsung + Windows couples and parents with full phones; students and professionals who refuse subscriptions; then privacy-minded users abroad.

**Free:** one phone, automatic backup, gallery, verified cleanup, restore. Home Disks already gives one phone automatic backup for free, so locking that would lose the comparison. Never charge for safety or for getting photos back.

**Paid, once per household:** extra phones, shared library with private spaces, automatic second copy to an external drive, advanced search.

**Price (inference):** ₹399 in India, about three months of Google's 100 GB plan and above Home Disks' ₹199, so the household features must justify it. $14.99 elsewhere, between Home Disks and PhotoSync's lifetime price. For scale, 500 Indian sales gross about ₹2 lakh before fees and tax.

**Channels**
- **Google Play:** new personal accounts need 12 testers for 14 continuous days ([Google](https://support.google.com/googleplay/android-developer/answer/14151465)).
- **Microsoft Store:** free registration, free signing for MSIX packages, and 100% of revenue kept with your own payment system ([Microsoft](https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/)).
- **GitHub:** keep it for transparency and technical users.
- **Marketing:** short Hindi and English "phone storage full" videos, Samsung communities, and guides on replacing Gallery-OneDrive sync.

**First 90 days**
- **Days 1-30:** make automatic backup reliable; recruit 20-30 households; register as a developer; start the Play test.
- **Days 31-60:** launch free on both stores; add household sharing and second copy; collect feedback by opt-in form, since there is no telemetry.
- **Days 61-90:** offer a founder price to active households. Continue if at least 5% of active households pay and four-week retention exceeds 40%. Otherwise keep it as a free portfolio project. These thresholds are my judgement.

**Must be true before charging**
1. Zero lost photos across at least 25 households and 30 days, including sleep, full disk and dropped Wi-Fi.
2. At least 95% of eligible days back up without opening the app, on the four main phone brands.
3. Cleanup rechecks the laptop file at deletion time and uses the phone's trash where possible.
4. Restore to a new phone works.
5. Encrypted transfer, privacy policy, refund terms and a support address exist.

## Largest risks

| Risk | Response |
|---|---|
| **Single copy.** Cleanup turns a "backup" into the only copy. Even data-centre drives fail at about 1.4% a year ([Backblaze](https://www.backblaze.com/blog/backblaze-drive-stats-for-q1-2026/)); theft and drops add to that | Warn plainly before cleanup; offer a second copy |
| **Google** adds Samsung or a gallery | Compete on cleanup and household; keep costs near zero |
| **Laptop asleep, or phone kills the app** | Catch up on wake; show "last backed up"; alert after three days |
| **APK rules.** Global rollout is due in 2027 ([Google](https://support.google.com/android-developer-console/answer/16561738?hl=en)); no Indian date found. Unregistered apps need a 24-hour delay ([Google](https://support.google.com/android/answer/17588095?hl=en)) | Full account, $25. The free limited account stops at 50 devices |
| **Play photo permission** is for apps built around broad photo access; backup is not named ([policy](https://support.google.com/googleplay/android-developer/answer/14115180)) | Present the app as gallery and manager; declare early |
| **Local network permission** once targeting Android 17 ([Android](https://developer.android.com/privacy-and-security/local-network-permission)) | Explain it during pairing |
| **Windows warnings.** Microsoft's signing service excludes individuals in India ([Microsoft](https://learn.microsoft.com/azure/artifact-signing/quickstart)) | Use the Store's MSIX route |
| **Support load** from routers, firewalls and phone brands | Built-in connection test; brand-specific guides |

## Features ranked by effect

Rank and size are my inference; the evidence is linked above.

| # | Feature | Why | Effect | Size |
|---|---|---|---|---|
| 1 | Backup health: last success, pending count, reason for failure, alert | Immich, FolderSync complaints | Trust | Medium |
| 2 | Second copy to external drive, with reminder | Single-copy risk | Trust, pay | Medium |
| 3 | Household library: private by default, chosen sharing | Mylio withdrew family plans | Pay | Large |
| 4 | Smart cleanup: keep favourites, recent and WhatsApp; preview space gained | Immich; VaultDrive charges for cleanup | Trust, pay | Small-medium |
| 5 | Restore to a new phone | Home Disks promises it free | Trust | Medium |
| 6 | WhatsApp media rules and duplicate removal | Home Disks charges for WhatsApp folders | Pay | Medium |
| 7 | Samsung/OneDrive migration guide and import | Sync ended in September | Acquisition | Small |
| 8 | On-device face and text search | Tonfotos charges for unlimited people | Pay | Large |
| 9 | Hindi and regional languages | First market is India; no direct evidence | Acquisition | Small |
| 10 | Viewing or backup away from home | TonfotosSync offers it | Pay, but costly support | Large |

Do 1, 2, 4 and 5 before 3. Skip 10 this year.

## Not verified

- Quick Share's behaviour on a real phone, its final Samsung status, and its availability in India.
- Reddit could not be opened. Complaints come from store reviews, GitHub and forums, and are individual reports, not measured rates.
- iMazing's current price, Amazon Photos and OneDrive terms in India, PhotoSync's exact Android plan prices, and official US Google One prices.
- Whether Home Disks deletes phone copies itself. Its website and Play listing also disagree on whether screenshots are free.
- Play "item" ranges can include one-off, subscription and older products.
