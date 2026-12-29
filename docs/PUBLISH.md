# Putting Dumpy on GitHub

Two repositories:

- **dumpy**: all the code (this folder). `.gitignore` leaves out signing keys, test files and builds. Never upload `phone-app/signing` or `strewn/android/signing`: whoever has them can release fake updates.
- **DumpyWeb**: only the finished web app for iPhone, iPad and Mac. Vercel publishes it at https://dumpyy.vercel.app on each push.

**Update the web app:** `node web-app/build.mjs`, copy `web-app/dist` into the DumpyWeb folder (keep `.git`, `.gitignore`, `.vercel` and `vercel.json`), commit and push.

**Windows and Android:** in **dumpy**, Releases, **Create a new release**, tag `v0.9.13`. Attach `Dumpy-Setup.exe` and `Dumpy-Android.apk` from `github-release` and keep these names. The download page looks for them at the `releases` address in `web-app/site.json`. That repository must be public, or nobody else can download them.

Do not change the web address later. The photos people added belong to that address.
