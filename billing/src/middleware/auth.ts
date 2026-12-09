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
  Variables: {
    userId: string;
    userEmail: string;
    projectId: string;
    userProjectId: string | null;
    environment?: 'test' | 'live';
  };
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
  project_id: string | null;
}

/** Authenticate once, preserve project identity, then run handlers outside the
 * authentication catch so route failures keep their real status. */
export const requireUser = createMiddleware<Env>(async (c, next) => {
  const token = getSessionToken(c);
  if (!token) return c.json({ ok: false, error: 'Unauthorized' }, 401);
  let row: SessionRow | null = null;
  if (c.env.AUTH_DB) {
    try {
      row =
        await c.env.AUTH_DB.prepare(`SELECT s.user_id, u.email, u.blocked, u.project_id
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND s.expires_at > ? AND u.email_verified = 1 AND u.deleted_at IS NULL LIMIT 1`)
          .bind(token, Math.floor(Date.now() / 1000))
          .first<SessionRow>();
    } catch {
      /* Cross-account deployments use the Auth Worker. */
    }
  }
  if (!row) {
    try {
      const authUrl = getBillingConfig(
        c.env as unknown as Record<string, string | undefined>
      ).authUrl;
      const res = await fetch(`${authUrl}/v1/session`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: { id: string; email: string; emailVerified?: boolean };
        profile?: { projectId: string | null };
      };
      if (!res.ok || !data.ok || !data.user?.emailVerified || !data.profile)
        return c.json(
          { ok: false, error: 'Invalid or unverified session' },
          401
        );
      row = {
        user_id: data.user.id,
        email: data.user.email,
        blocked: 0,
        project_id: data.profile.projectId,
      };
    } catch {
      return c.json(
        { ok: false, error: 'Authorization service unavailable' },
        503
      );
    }
  }
  if (row.blocked) return c.json({ ok: false, error: 'Blocked' }, 403);
  const requestedProject = c.req.query('projectId');
  if (row.project_id && requestedProject && row.project_id !== requestedProject)
    return c.json(
      { ok: false, error: 'Session belongs to another project' },
      403
    );
  c.set('userId', row.user_id);
  c.set('userEmail', row.email);
  c.set('userProjectId', row.project_id);
  c.header('Cache-Control', 'no-store');
  await next();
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
  let targetUserId: string | undefined;
  const resource = c.req.path.match(
    /^\/v1\/admin\/(plans|refunds|coupons|grants)\/([^/]+)/
  );
  if (resource) {
    const tables: Record<string, string> = {
      plans: 'plans',
      refunds: 'refund_requests',
      coupons: 'coupons',
      grants: 'access_grants',
    };
    const sql = `SELECT project_id FROM ${tables[resource[1]]} WHERE id = ?`;
    const row = await c.env.DB.prepare(sql)
      .bind(decodeURIComponent(resource[2]))
      .first<{ project_id: string }>();
    if (!row) return c.json({ ok: false, error: 'Not found' }, 404);
    projectId = row.project_id;
  } else if (c.req.method === 'POST') {
    const body = await c.req
      .json<{ projectId?: unknown; userId?: unknown }>()
      .catch(() => null);
    if (typeof body?.projectId === 'string') projectId = body.projectId;
    if (
      c.req.path.replace(/\/$/, '') === '/v1/admin/grants' &&
      typeof body?.userId === 'string'
    )
      targetUserId = body.userId;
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
      const res = await fetch(
        `${authUrl}/v1/key/authorize${targetUserId ? `?userId=${encodeURIComponent(targetUserId)}` : ''}`,
        {
          method: 'POST',
          headers: { 'X-Secret-Key': key },
          signal: AbortSignal.timeout(10000),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        projectId?: string;
        environment?: 'test' | 'live';
      };
      if (!res.ok || !data.ok || data.projectId !== projectId)
        return c.json({ ok: false, error: 'Forbidden' }, 403);
      if (data.environment) c.set('environment', data.environment);
      c.set('userId', `project:${projectId}`);
    } else {
      const token = getSessionToken(c);
      if (!token) return c.json({ ok: false, error: 'Unauthorized' }, 401);
      const res = await fetch(
        `${authUrl}/v1/projects/${encodeURIComponent(projectId)}/billing-access${targetUserId ? `?userId=${encodeURIComponent(targetUserId)}` : ''}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(10000),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        projectId?: string;
        environment?: 'test' | 'live';
        userId?: string;
      };
      if (!res.ok || !data.ok || data.projectId !== projectId || !data.userId)
        return c.json({ ok: false, error: 'Forbidden' }, 403);
      if (data.environment) c.set('environment', data.environment);
      c.set('userId', data.userId);
    }
  } catch {
    return c.json(
      { ok: false, error: 'Authorization service unavailable' },
      503
    );
  }
  c.set('projectId', projectId);
  await next();
});
