import { createMiddleware } from 'hono/factory';
import { getBillingConfig } from '../lib/config';
import { timingSafeEqualStr } from '../lib/crypto';

export type Env = {
  Bindings: {
    DB: D1Database;
    AUTH_DB?: D1Database;
    KV: KVNamespace;
    APP_URL: string;
    AUTH_URL: string;
    API_URL: string;
    PAYMENT_LINK_URL?: string;
    PAYMENT_SUCCESS_URL?: string;
    CORS_ORIGINS: string;
    PADDLE_ENVIRONMENT?: string;
    PADDLE_API_KEY?: string;
    PADDLE_WEBHOOK_SECRET?: string;
    PADDLE_CLIENT_TOKEN?: string;
    PADDLE_DEFAULT_ENVIRONMENT?: string;
    PADDLE_SANDBOX_API_KEY?: string;
    PADDLE_SANDBOX_WEBHOOK_SECRET?: string;
    PADDLE_SANDBOX_CLIENT_TOKEN?: string;
    PADDLE_PRODUCTION_API_KEY?: string;
    PADDLE_PRODUCTION_WEBHOOK_SECRET?: string;
    PADDLE_PRODUCTION_CLIENT_TOKEN?: string;
    BILLING_ADMIN_SECRET?: string;
  };
  Variables: { userId: string; userEmail: string };
};

export const SESSION_COOKIE = 'slyxup_session';
export const SESSION_COOKIE_HOST = '__Host-slyxup_session';

/** Session token — Bearer preferred for per-platform isolation, then host cookie, then legacy */
export function getSessionToken(c: {
  req: { header: (name: string) => string | undefined };
}): string | undefined {
  const auth = c.req.header('Authorization');
  if (auth?.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookie = c.req.header('Cookie') ?? '';
  for (const name of [SESSION_COOKIE_HOST, SESSION_COOKIE]) {
    const match = cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    if (match) {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

interface SessionRow {
  user_id: string;
  email: string;
  blocked: number;
}

/**
 * Validates the auth session by calling the Auth Worker /v1/session
 * (works for both local and prod without duplicating auth tables into billing D1).
 * Falls back to direct AUTH_DB read for performance when available.
 */
export const requireUser = createMiddleware<Env>(async (c, next) => {
  const token = getSessionToken(c);
  if (!token) return c.json({ ok: false, error: 'Unauthorized' }, 401);

  // Use the Auth Worker over HTTP for cross-account deployments. AUTH_DB is
  // optional and retained only for same-account/local compatibility.
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const row = c.env.AUTH_DB
      ? await c.env.AUTH_DB.prepare(
          `SELECT s.user_id, u.email, u.blocked
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ? AND u.email_verified = 1 AND u.deleted_at IS NULL LIMIT 1`
        )
          .bind(token, nowSec)
          .first<SessionRow>()
      : null;
    if (row) {
      if (row.blocked) return c.json({ ok: false, error: 'Blocked' }, 403);
      c.set('userId', row.user_id);
      c.set('userEmail', row.email);
      await next();
      return;
    }
  } catch {
    // AUTH_DB may not have auth tables in local dev (different Miniflare instance) — fall through to HTTP
  }

  // Fallback: call auth service via HTTP (no duplication, works for local dev with different D1 instances)
  try {
    const authUrl = getBillingConfig(
      c.env as unknown as Record<string, string | undefined>
    ).authUrl;
    const res = await fetch(`${authUrl}/v1/session`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      user?: { id: string; email: string };
    };
    if (!res.ok || !data.ok || !data.user) {
      return c.json({ ok: false, error: 'Invalid session' }, 401);
    }
    c.set('userId', data.user.id);
    c.set('userEmail', data.user.email);
    await next();
    return;
  } catch {
    return c.json({ ok: false, error: 'Invalid session' }, 401);
  }
});

/** Project-bound management authorization. Sessions need owner/admin membership;
 * project secret keys authorize only their own project. Never fall back from an
 * invalid supplied machine credential to an ambient browser cookie. */
export const requireAdmin = createMiddleware<Env>(async (c, next) => {
  c.header('Cache-Control', 'no-store');
  const bearer = c.req.header('Authorization')?.replace(/^Bearer /, '');
  const key =
    c.req.header('X-Secret-Key') ??
    (bearer?.startsWith('sk_') ? bearer : undefined);
  const globalSecret = c.env.BILLING_ADMIN_SECRET;
  if (globalSecret && bearer && timingSafeEqualStr(bearer, globalSecret)) {
    if (c.req.header('Origin'))
      return c.json({ ok: false, error: 'Server requests only' }, 403);
    c.set('userId', 'system:billing-admin');
    await next();
    return;
  }

  // Resource IDs are resolved from billing's own database, never from a caller's
  // claimed projectId. A mismatched query/body cannot retarget another project.
  let projectId = c.req.query('projectId');
  const resource = c.req.path.match(/^\/v1\/admin\/(plans|refunds)\/([^/]+)/);
  if (resource) {
    const sql =
      resource[1] === 'plans'
        ? 'SELECT project_id FROM plans WHERE id = ?'
        : 'SELECT project_id FROM refund_requests WHERE id = ?';
    const row = await c.env.DB.prepare(sql)
      .bind(decodeURIComponent(resource[2]))
      .first<{ project_id: string }>();
    if (!row) return c.json({ ok: false, error: 'Not found' }, 404);
    projectId = row.project_id;
  } else if (c.req.method === 'POST') {
    const body = await c.req.json<{ projectId?: unknown }>().catch(() => null);
    if (typeof body?.projectId === 'string') projectId = body.projectId;
  }
  if (!projectId)
    return c.json({ ok: false, error: 'projectId required' }, 400);
  const authUrl = getBillingConfig(
    c.env as unknown as Record<string, string | undefined>
  ).authUrl;
  try {
    if (key !== undefined) {
      if (c.req.header('Origin') || !key.startsWith('sk_'))
        return c.json({ ok: false, error: 'Server secret key required' }, 403);
      const res = await fetch(`${authUrl}/v1/key/authorize`, {
        method: 'POST',
        headers: { 'X-Secret-Key': key },
        signal: AbortSignal.timeout(10000),
      });
      const data = (await res.json()) as { ok?: boolean; projectId?: string };
      if (!res.ok || !data.ok || data.projectId !== projectId)
        return c.json({ ok: false, error: 'Forbidden' }, 403);
      c.set('userId', `project:${projectId}`);
    } else {
      const token = getSessionToken(c);
      if (!token) return c.json({ ok: false, error: 'Unauthorized' }, 401);
      const res = await fetch(
        `${authUrl}/v1/projects/${encodeURIComponent(projectId)}/billing-access`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(10000),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        projectId?: string;
        userId?: string;
      };
      if (!res.ok || !data.ok || data.projectId !== projectId || !data.userId)
        return c.json({ ok: false, error: 'Forbidden' }, 403);
      c.set('userId', data.userId);
    }
  } catch {
    return c.json(
      { ok: false, error: 'Authorization service unavailable' },
      503
    );
  }
  await next();
});
