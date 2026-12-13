import { getDoc } from './src/docs/manifest';

interface Env {
  ASSETS: Fetcher;
  BILLING_UPSTREAM: string;
  AUTH_UPSTREAM: string;
}

async function proxyBillingPay(request: Request, env: Env): Promise<Response> {
  const incoming = new URL(request.url);
  const upstreamPath = incoming.pathname === '/pay/' ? '/pay' : incoming.pathname;
  const target = new URL(upstreamPath, env.BILLING_UPSTREAM);
  target.search = incoming.search;
  const upstream = await fetch(new Request(target, request));
  const headers = new Headers(upstream.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}

/**
 * Keep the OAuth provider callback on our branded hostname. Google/Chrome
 * can flag a workers.dev callback as a look-alike of the product domain;
 * proxying the callback through stack.slyxup.com avoids that interstitial
 * while preserving the auth worker's state, PKCE and cookie checks.
 */
async function proxyAuthOAuth(request: Request, env: Env): Promise<Response> {
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname, env.AUTH_UPSTREAM);
  target.search = incoming.search;
  const headers = new Headers(request.headers);
  headers.delete('Host');
  const upstream = await fetch(
    new Request(target, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
      redirect: 'manual',
    })
  );
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set('Cache-Control', 'no-store');
  responseHeaders.set('Referrer-Policy', 'no-referrer');
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

// Always serve pre-rendered guides. The build renders the actual React docs
// and emits complete Markdown alongside them; no user-agent detection.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith('/v1/verification/')) {
      const allowed = ['/v1/verification/confirm', '/v1/verification/reset', '/v1/verification/verify', '/v1/verification/password/reset'];
      if (!allowed.includes(path)) return new Response('Not found', { status: 404 });
      const target = new URL(path + url.search, env.AUTH_UPSTREAM);
      const headers = new Headers(request.headers);
      // Hosted token operations need neither platform cookies nor bearer tokens.
      headers.delete('Cookie');
      headers.delete('Authorization');
      const upstream = await fetch(new Request(target, {
        method: request.method, headers,
        body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
        redirect: 'manual',
      }));
      const responseHeaders = new Headers(upstream.headers);
      responseHeaders.delete('Set-Cookie');
      responseHeaders.set('Cache-Control', 'no-store');
      responseHeaders.set('Referrer-Policy', 'no-referrer');
      return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
    }
    if (path.startsWith('/v1/oauth/')) return proxyAuthOAuth(request, env);
    if (path.startsWith('/v1/billing/')) return proxyBillingPay(request, env);
    if (path === '/llms-full.txt') return env.ASSETS.fetch(request);
    if (path === '/privacy' || path === '/privacy/') {
      const asset = new URL(request.url);
      asset.pathname = '/privacy.html';
      const response = await env.ASSETS.fetch(new Request(asset, request));
      const headers = new Headers(response.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=300');
      return new Response(response.body, { status: response.status, headers });
    }
    if (path === '/docs' || path === '/docs/' || path.startsWith('/docs/')) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
      const raw = url.searchParams.get('format') ?? url.searchParams.get('raw');
      const markdown = path.endsWith('.md') || ['md', 'markdown', '1'].includes(raw ?? '') || /text\/(markdown|plain)/.test(request.headers.get('Accept') ?? '');
      const slug = path.replace(/^\/docs\/?/, '').replace(/\/$/, '').replace(/\.md$/, '');
      if (slug && !getDoc(slug)) return new Response('Documentation page not found', { status: 404 });
      const asset = new URL(request.url);
      asset.pathname = !slug && markdown ? '/llms-full.txt' : `/readable/${slug || 'index'}.${markdown ? 'md' : 'html'}`;
      asset.search = '';
      const response = await env.ASSETS.fetch(new Request(asset, request));
      const headers = new Headers(response.headers);
      headers.set('Content-Type', markdown ? 'text/markdown; charset=utf-8' : 'text/html; charset=utf-8');
      headers.set('Vary', 'Accept');
      headers.set('Cache-Control', 'public, max-age=300');
      return new Response(response.body, { status: response.status, headers });
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
