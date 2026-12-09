import { createMiddleware } from 'hono/factory';
import { getBillingConfig } from '../lib/config';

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

/** Bearer BILLING_ADMIN_SECRET guard for plan management (CLI / curl / dashboard-less ops)
 * Also allows project owners via their developer session (so dashboard can manage its own plans without the admin secret)
 */
export const requireAdmin = createMiddleware<Env>(async (c, next) => {
  const secret = c.env.BILLING_ADMIN_SECRET;
  const auth = c.req.header('Authorization');
  if (secret && auth === `Bearer ${secret}`) {
    await next();
    return;
  }
  // Fallback: allow project owner via session (dashboard UX) — try AUTH_DB first, then HTTP
  const token = getSessionToken(c);
  if (token) {
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const row = c.env.AUTH_DB
        ? await c.env.AUTH_DB.prepare(
            'SELECT s.user_id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND u.blocked = 0 AND u.email_verified = 1 AND u.deleted_at IS NULL LIMIT 1'
          )
            .bind(token, nowSec)
            .first<{ user_id: string }>()
        : null;
      if (row) {
        c.set('userId', row.user_id);
        await next();
        return;
      }
    } catch {}
    try {
      const authUrl = getBillingConfig(
        c.env as unknown as Record<string, string | undefined>
      ).authUrl;
      const res = await fetch(`${authUrl}/v1/session`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        user?: { id: string };
      };
      if (res.ok && data.ok && data.user) {
        c.set('userId', data.user.id);
        await next();
        return;
      }
    } catch {}
  }
  return c.json({ ok: false, error: 'Unauthorized' }, 401);
});
