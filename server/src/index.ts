// Mycelium DNS: DNS-over-HTTPS forwarder that remembers (time, domain) for 24 h per id. No IPs are read or stored.
import { b64urlDecode, questionName } from './dns.ts';
import { type D1, deriveId, ID_RE, newSecret, PAGE_MAX, parseSince, purge, readPage, SECRET_RE, store } from './logs.ts';
import { mobileconfig } from './profile.ts';

export interface Env {
  DB: D1;
  UPSTREAM: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

const DNS_TYPE = 'application/dns-message';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const text = (body: string, status: number) => new Response(body, { status, headers: { 'content-type': 'text/plain' } });

async function dnsQuery(req: Request, env: Env, ctx: Ctx, id: string): Promise<Response> {
  let wire: Uint8Array | null;
  let upstreamInit: RequestInit;
  let upstreamUrl = env.UPSTREAM;
  if (req.method === 'GET') {
    const dns = new URL(req.url).searchParams.get('dns');
    if (!dns) return text('missing dns parameter', 400);
    upstreamUrl += `?dns=${encodeURIComponent(dns)}`;
    upstreamInit = { method: 'GET', headers: { accept: DNS_TYPE } };
    wire = b64urlDecode(dns);
  } else if (req.method === 'POST') {
    const body = new Uint8Array(await req.arrayBuffer());
    if (body.length === 0 || body.length > 65535) return text('bad body', 400);
    upstreamInit = { method: 'POST', headers: { accept: DNS_TYPE, 'content-type': DNS_TYPE }, body };
    wire = body;
  } else {
    return text('method not allowed', 405);
  }

  // Logging must never block or break DNS.
  try {
    const name = wire ? questionName(wire) : null;
    if (name) ctx.waitUntil(store(env.DB, id, Math.floor(Date.now() / 1000), name).catch(() => undefined));
  } catch {
    // ignore
  }

  let up: Response;
  try {
    up = await fetch(upstreamUrl, upstreamInit);
  } catch {
    return text('upstream unreachable', 502);
  }
  const headers = new Headers({ 'content-type': up.headers.get('content-type') ?? DNS_TYPE });
  const cc = up.headers.get('cache-control');
  if (cc) headers.set('cache-control', cc);
  return new Response(up.body, { status: up.status, headers });
}

async function logs(req: Request, env: Env): Promise<Response> {
  const secret = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!SECRET_RE.test(secret)) return json({ error: 'unauthorized' }, 401);
  const id = await deriveId(secret);
  const q = new URL(req.url).searchParams;
  const since = parseSince(q.get('since'), Math.floor(Date.now() / 1000));
  if (since === null) return json({ error: 'bad since' }, 400);
  try {
    const page = await readPage(env.DB, id, since, q.get('cursor'), Number(q.get('limit') ?? PAGE_MAX));
    return json({ id, ...page });
  } catch (e) {
    if (e instanceof RangeError) return json({ error: 'bad cursor' }, 400);
    return json({ error: 'storage unavailable' }, 503);
  }
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url);
    const [, head, id, extra] = url.pathname.split('/');
    if (head === 'dns-query' && id && ID_RE.test(id) && extra === undefined) return dnsQuery(req, env, ctx, id);
    if (head === 'profile' && id && ID_RE.test(id) && extra === undefined && req.method === 'GET') {
      return new Response(await mobileconfig(url.origin, id), {
        headers: { 'content-type': 'application/x-apple-aspen-config', 'content-disposition': 'attachment; filename="mycelium-dns.mobileconfig"' },
      });
    }
    if (url.pathname === '/new' && req.method === 'POST') return json(await newSecret());
    if (url.pathname === '/logs' && req.method === 'GET') return logs(req, env);
    if (url.pathname === '/') return text('Mycelium DNS. See the Mycelium app.', 200);
    return text('not found', 404);
  },

  async scheduled(_controller: unknown, env: Env): Promise<void> {
    await purge(env.DB, Math.floor(Date.now() / 1000));
  },
};
