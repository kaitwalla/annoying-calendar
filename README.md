# Annoying Calendar

Annoying Calendar is a menu-bar app for macOS 14 or later. It shows your agenda
and month view, opens meeting links, and displays full-screen reminders.

## Set up

1. Add your calendar accounts in Calendar or under System Settings → Internet Accounts.
2. In Annoying Calendar, click **Allow calendar access** and grant full access.
   macOS may ask again after an update.
3. In **Settings → Calendars to show**, choose calendars by account and click
   **Save calendars**. Under **Meeting reminders**, enable alerts, choose lead
   times, and preview the full-screen reminder.

Click the menu-bar icon or press Control–Option–Shift–Command–Y to toggle the
window. Closing it keeps reminders running. Right-click the icon for Launch
at Login and Quit.

## Download

Get the signed, notarized DMG from the
[latest release](https://github.com/kaitwalla/annoying-calendar/releases/latest),
or see the [product page](https://kaitwalla.github.io/annoying-calendar/).

## Build and verify

Install the Xcode command-line tools with `xcode-select --install`, then run
`npm ci`. Run `npm start` to launch locally or `npm run dist` to build a
universal app under `app/dist/packages/`. Run the tests with `npm test`; the
EventKit helper tests run only on macOS.

## Signing and release

Builds are signed with the first Developer ID Application identity in your
Keychain, with hardened runtime. Without one, set
`CSC_IDENTITY_AUTO_DISCOVERY=false` for an unsigned build.

`npm run release` also builds `Annoying-Calendar.dmg`. Set
`APPLE_KEYCHAIN_PROFILE` (from `xcrun notarytool store-credentials`) to notarize
and staple both the app and the DMG.

## Screenshots

Captures all eight themes and the full-screen reminder with synthetic events into `app/dist/shots/`:

```sh
docker run --rm -v "$PWD":/app -v annoying-calendar-nm:/app/node_modules -w /app -e ELECTRON_SKIP_BINARY_DOWNLOAD=1 node:24 sh -c "npm ci && npm run build"
docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.55.0-noble bash -lc "cd /tmp && npm i playwright@1.55.0 >/dev/null 2>&1 && cd /work && NODE_PATH=/tmp/node_modules sh -c 'node app/test/theme-shots.cjs && node app/test/reminder-shots.cjs'"
```

To update the product page, export them as JPEGs to `site/img/<theme>/<view>.jpg`.
`npm run site` assembles the page into `app/dist/site/` for a local preview
(serve it over HTTP; it loads `themes.mjs` as a module). GitHub Pages deploys it
on every push to `main`.
