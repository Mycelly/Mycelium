# Mycelium for Android (android-clean)

A clean, one-screen Android app on the existing `:engine`. Everything runs on the phone.
`app/` (the old demo with the garden, chat and AI) is unchanged; both can be installed side by side.

- Module `android-clean/`, applicationId `app.mycelium.protect`, name Mycelium. Kotlin, Compose, light and dark,
  Soft colours from `mobile/src/theme/soft.ts`.
- Uses only `MyceliumEngine.call` (docs/api.md): `seed_apps`, `apps`, `watch`, `watched`, `vpn`, `sql` (read-only),
  `rules`, `block`, `unblock`, `usage_access`, `usage_access_settings`. No engine changes.
- Engine notification strings are overridden in `android-clean/src/main/res/values/strings.xml`.

## What the screen does
- Start: asks for notifications (Android 13+), watches every launchable app (system apps too), asks for VPN consent,
  starts the local DNS-only VPN. While it runs, newly installed launchable apps are added (package-added receiver).
- Shows the last 24 h: lookups, tracker lookups, blocked lookups, and tracker companies with the apps that contacted them.
  `guess_fg` attributions show "(guessed)"; rows without an app show "Unknown app".
- Block / Unblock per company (company rule for all apps). "Block all trackers" adds a rule for every company in
  `engine/src/main/assets/trackers.json` after a confirm with a breakage warning. "Unblock all" removes every rule.
- Blocking applies to new connections only.
- "Show app names" card opens Usage access; it only improves the foreground guess when Android cannot name the app.
- Folded help: Private DNS off, Chrome secure DNS off, Xiaomi autostart, no battery limits, one VPN at a time.

## Build
No local Android SDK on the Windows machine, so CI builds it: `.github/workflows/android-clean.yml` runs
`./gradlew :engine:testDebugUnitTest :android-clean:assembleDebug` and uploads `mycelium-protect-debug` (the APK).
Locally with JDK 17 + Android SDK 36: the same command; the APK is in `android-clean/build/outputs/apk/debug/`.

CI debug APKs are signed with a fresh debug key per runner, so installing a newer CI build over an older one may need
an uninstall first (this deletes the on-device log).

## Limits (same as the engine)
DNS lookups, times and apps only, never contents. Private DNS, app-level secure DNS and hardcoded IPs bypass the VPN.
Only one VPN can run at a time, so this app and the old `app.mycelium` cannot protect at the same time.
