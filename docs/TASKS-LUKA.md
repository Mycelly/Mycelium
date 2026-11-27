# Tasks — Luka

Owns: mobile/src/capture, tools/, app/ and engine/ (Android), docs/STATUS-LUKA.md.
Secrets in a gitignored .env. Never commit keys, DNS logs or real report files.

1. [x] tools/dns-probe: poll NextDNS logs (GET /profiles/:profile/logs, X-Api-Key), match trackers with
       engine/src/main/assets/trackers.json, compare default vs raw=1, confirm real iPhone traffic appears.
2. [x] fetchContacts and summarize in mobile/src/capture, with tests. Same matching as Trackers.kt.
3. [ ] Test the full app on the iPhone in Expo Go.
4. [ ] importPrivacyReport, developed against a real export locally; only fake fixtures in the repo
       (mobile/src/capture/fixtures/*.ndjson).
5. [ ] Android and Samsung check. JDK 17 and SDK 36 only if building the Kotlin app.
       Ask before uninstalling anything.
