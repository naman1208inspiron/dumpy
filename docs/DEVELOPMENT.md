# Working on Dumpy

Only for people who want to change the code. To use Dumpy, follow the [README](../README.md).

    npm run dev            laptop app
    npm test               all tests
    npm run build:phone    phone app (needs the Android SDK and a JDK)
    npm run dist           installer

| Path | What it is |
|---|---|
| `src/main`, `src/ui` | Laptop app |
| `helper` | Small Windows programs: one talks to phones over the cable, one hands files to WhatsApp, Telegram and the Windows share window |
| `phone-app` | Android app; its screens are in `phone-app/web` and share the globe with `src/ui` |
| `strewn` | The photo dump editor, also an app of its own. Dumpy includes it unchanged; `src/create` fits it in |

`phone-app/signing` (never in the repository) holds the key that phone updates must be signed with. Keep a copy somewhere safe and never share it.
