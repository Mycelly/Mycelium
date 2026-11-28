// iOS configuration profile: com.apple.dnsSettings.managed (manual install allowed, iOS 14+).
// Contains only the DoH URL with the id. The secret is never in it.

async function uuid(seed: string): Promise<string> {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed)))]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Short id in the name, so the app's and the website's profiles can be told apart in Settings. */
export const profileName = (id: string) => `Mycelium DNS · ${id.slice(0, 4)}`;

/** Steps shown on /install/<id>. Without the tags they equal the app's INSTALL_STEPS (mobile test). */
export const INSTALL_STEPS = [
  'Tap <b>Download profile</b>, then <b>Allow</b>.',
  'Tap <b>Close</b>.',
  'Open the <b>Settings</b> app.',
  'Tap <b>Profile Downloaded</b>, near the top.',
  'Tap <b>Install</b>, enter your passcode, then tap <b>Install</b> again. <span class="red">"Not Signed"</span> in red is expected: this profile is not signed.',
  'Return to Mycelium.',
];

/** Install page for an id (validated by the caller). Inline CSS only, no scripts, no external assets, no secret. */
export function installPage(id: string): string {
  const name = profileName(id);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>Install ${name}</title>
<style>
:root { --bg: #f2f2f7; --surface: #fff; --text: #000; --muted: #6b6b70; --separator: #e5e5ea; --accent: #007aff; --red: #ff3b30; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #000; --surface: #1c1c1e; --text: #fff; --muted: #8e8e93; --separator: #38383a; --accent: #0a84ff; --red: #ff453a; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 17px/1.4 -apple-system, BlinkMacSystemFont, system-ui, sans-serif; -webkit-text-size-adjust: 100%; }
main { max-width: 480px; margin: 0 auto; padding: max(24px, env(safe-area-inset-top)) 16px max(32px, env(safe-area-inset-bottom)); }
h1 { font-size: 28px; line-height: 1.2; margin: 8px 0 4px; }
p { margin: 12px 0; }
.muted { color: var(--muted); font-size: 15px; }
.button { display: block; text-align: center; background: var(--accent); color: #fff; text-decoration: none; font-weight: 600; padding: 14px 16px; border-radius: 12px; margin: 20px 0; }
ol { background: var(--surface); border-radius: 12px; margin: 0; padding: 0 16px; list-style: none; counter-reset: step; }
li { counter-increment: step; display: flex; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--separator); }
li:last-child { border-bottom: 0; }
li::before { content: counter(step); flex: none; width: 24px; height: 24px; border-radius: 12px; background: var(--separator); color: var(--accent); font-size: 13px; font-weight: 700; line-height: 24px; text-align: center; }
.red { color: var(--red); font-weight: 600; }
</style>
</head>
<body>
<main>
<h1>Install ${name}</h1>
<p class="muted">Open this page in Safari on the iPhone, iPad or Mac you want to monitor.</p>
<a class="button" href="/profile/${id}">Download profile</a>
<ol>
${INSTALL_STEPS.map((s) => `<li><span>${s}</span></li>`).join('\n')}
</ol>
<p class="muted">Install within 8 minutes, or the iPhone deletes the downloaded profile; then tap Download profile again. No Profile Downloaded in Settings? Open Settings &gt; General &gt; VPN &amp; Device Management, tap the downloaded profile and tap Install.</p>
<p class="muted">Another DNS profile installed (like NextDNS)? Choose ${name} under Settings &gt; General &gt; VPN &amp; Device Management &gt; DNS.</p>
<p class="muted">Mac (not tested yet): click Download profile, then open System Settings &gt; General &gt; Device Management, double-click the profile under Downloaded and click Install.</p>
<p class="muted">The profile sends this device's DNS lookups, encrypted, to the Mycelium server on Cloudflare. The server and Cloudflare see every domain looked up. The server keeps the time, the domain and whether it was blocked for 24 hours and does not keep your IP address. If you block domains, it keeps that block list until you unblock them. Remove the profile in Settings &gt; General &gt; VPN &amp; Device Management to stop.</p>
</main>
</body>
</html>
`;
}

export async function mobileconfig(origin: string, id: string): Promise<string> {
  const url = `${origin}/dns-query/${id}`;
  const [outer, inner] = await Promise.all([uuid(`profile:${id}`), uuid(`dns:${id}`)]);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>DNSSettings</key>
      <dict>
        <key>DNSProtocol</key>
        <string>HTTPS</string>
        <key>ServerURL</key>
        <string>${url}</string>
      </dict>
      <key>PayloadDisplayName</key>
      <string>${profileName(id)}</string>
      <key>PayloadIdentifier</key>
      <string>dev.mycelium.dns.${id}.settings</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>${inner}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Sends this device's DNS lookups, encrypted, to the Mycelium server on Cloudflare. The server and Cloudflare see every domain looked up. The server keeps the time, the domain and whether it was blocked, deletes them after 24 hours, and does not keep your IP address. A block list, if you make one, is kept until you unblock the domains. On an iPhone, lookups from devices using its Personal Hotspot can be included, and we can't tell which device made them. Remove this profile to stop.</string>
  <key>PayloadDisplayName</key>
  <string>${profileName(id)}</string>
  <key>PayloadIdentifier</key>
  <string>dev.mycelium.dns.${id}</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${outer}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}
