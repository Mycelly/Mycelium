// RFC 8484 helpers. Only the question name is read; nothing else from the query is kept.

export function b64urlDecode(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
    return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
}

/** First question name, lowercase, no trailing dot. null if the message is not a plain DNS query. */
export function questionName(msg: Uint8Array): string | null {
  if (msg.length < 17) return null;
  if (((msg[4] << 8) | msg[5]) < 1) return null;
  const labels: string[] = [];
  let i = 12;
  for (;;) {
    if (i >= msg.length) return null;
    const len = msg[i++];
    if (len === 0) break;
    if (len > 63 || i + len > msg.length) return null;
    labels.push(String.fromCharCode(...msg.subarray(i, i + len)).toLowerCase());
    i += len;
  }
  const name = labels.join('.');
  if (!name || name.length > 253 || !/^[a-z0-9_.-]+$/.test(name)) return null;
  return name;
}
