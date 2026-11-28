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
  <string>Sends this device's DNS lookups, encrypted, to the Mycelium server on Cloudflare. The server and Cloudflare see every domain looked up. The server keeps the time, the domain and whether it was blocked, deletes them after 24 hours, and does not keep your IP address. On an iPhone, lookups from devices using its Personal Hotspot can be included, and we can't tell which device made them. Remove this profile to stop.</string>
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
