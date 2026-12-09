import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import {
  clearSessionCookie,
  getRefreshToken,
  getSessionToken,
  setRefreshCookie,
  setSessionCookie,
} from '../lib/cookies';
import { sanitizeUser } from '../lib/sanitize';
import { signIn2FASchema, signInSchema, signUpSchema } from '../schemas/auth';
import { writeAuditLog } from '../services/audit.service';
import * as AuthService from '../services/auth.service';
import { verifyApiKey } from '../services/project.service';
import { dispatchWebhooks } from '../services/webhook.service';

type Bindings = {
  DB: D1Database;
  KV: KVNamespace;
  SESSION_SECRET: string;
  ENCRYPTION_KEY: string;
  APP_URL: string;
  CORS_ORIGINS: string;
};

const auth = new Hono<{ Bindings: Bindings }>();

/** IP + UA for session fingerprinting (Day 4). */
function requestMeta(c: {
  req: { header: (n: string) => string | undefined };
}): { ip: string | null; userAgent: string | null } {
  return {
    ip:
      c.req.header('CF-Connecting-IP') ??
      c.req.header('X-Forwarded-For') ??
      null,
    userAgent: c.req.header('User-Agent') ?? null,
  };
}

async function resolveProjectId(c: {
  req: { header: (n: string) => string | undefined };
  env: { DB: D1Database };
}): Promise<string | null | 'INVALID'> {
  const pk =
    c.req.header('X-Publishable-Key') ?? c.req.header('x-publishable-key');
  if (!pk) return null; // no key = platform bootstrap (developer first-auth) — allowed
  const info = await verifyApiKey(c.env, pk);
  if (!info) return 'INVALID';
  if (info.type !== 'publishable') return 'INVALID';
  return info.projectId;
}

auth.post('/sign-up', zValidator('json', signUpSchema), async (c) => {
  const input = c.req.valid('json');
  const resolved = await resolveProjectId(
    c as unknown as {
      req: { header: (n: string) => string | undefined };
      env: { DB: D1Database };
    }
  );
  if (resolved === 'INVALID') {
    return c.json(
      {
        ok: false,
        code: 'INVALID_PUBLISHABLE_KEY',
        error: 'Invalid publishable key',
      },
      401
    );
  }
  // If a valid publishable key was sent, scope the new user to its project
  // (overrides any body projectId to prevent cross-project spoofing)
  const projectId = resolved ?? input.projectId;
  try {
    const bootstrapToken =
      c.req.header('X-Bootstrap-Token') ?? c.req.header('x-bootstrap-token');
    const { sessionToken, refreshToken, expiresAt, refreshExpiresAt, user } =
      await AuthService.signUp(
        c.env as unknown as { DB: D1Database } & Record<
          string,
          string | undefined
        >,
        {
          ...input,
          projectId,
          bootstrapToken,
        },
        requestMeta(c)
      );
    void dispatchWebhooks(c.env, projectId ?? null, 'user.created', {
      id: user.id,
      email: user.email,
    });
    void writeAuditLog(
      c.env,
      'user.created',
      {
        projectId: projectId ?? null,
        userId: user.id,
        ipAddress: c.req.header('CF-Connecting-IP') ?? null,
        userAgent: c.req.header('User-Agent') ?? null,
      },
      { email: user.email }
    );
    // Per-platform isolation: only platform (no projectId) gets a host-only cookie.
    // Project users (with publishable key → projectId) use Bearer token only (per-origin localStorage) — no shared cookie → no cross-login overwrite.
    if (!projectId) {
      setSessionCookie(c, sessionToken, expiresAt);
      setRefreshCookie(c, refreshToken, refreshExpiresAt);
    }
    return c.json(
      {
        ok: true,
        user,
        sessionToken,
        refreshToken,
        expiresAt,
        refreshExpiresAt,
      },
      201
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed';
    if (msg === 'INVALID_BOOTSTRAP_TOKEN')
      return c.json(
        {
          ok: false,
          code: 'INVALID_BOOTSTRAP_TOKEN',
          error: 'Invalid bootstrap token',
        },
        403
      );
    if (msg === 'EMAIL_NOT_ALLOWED_FOR_BOOTSTRAP')
      return c.json(
        {
          ok: false,
          code: 'EMAIL_NOT_ALLOWED',
          error: 'Email not allowed for bootstrap',
        },
        403
      );
    return c.json({ ok: false, error: msg }, 400);
  }
});

auth.post('/sign-in', zValidator('json', signInSchema), async (c) => {
  const input = c.req.valid('json');
  const resolved = await resolveProjectId(
    c as unknown as {
      req: { header: (n: string) => string | undefined };
      env: { DB: D1Database };
    }
  );
  if (resolved === 'INVALID') {
    return c.json(
      {
        ok: false,
        code: 'INVALID_PUBLISHABLE_KEY',
        error:
          'Invalid publishable key — check NEXT_PUBLIC_SLYXUP_PUBLISHABLE_KEY',
      },
      401
    );
  }
  const projectId = resolved ?? input.projectId;
  try {
    const result = await AuthService.signIn(
      c.env,
      {
        ...input,
        projectId,
      },
      requestMeta(c)
    );
    if (result.requires2FA) {
      return c.json(
        {
          ok: false,
          code: '2FA_REQUIRED',
          error: 'Two-factor authentication required',
          challengeToken: result.challengeToken,
        },
        403
      );
    }
    const { user, sessionToken, refreshToken, expiresAt, refreshExpiresAt } =
      result;
    // Only platform logins get a cookie; project logins stay Bearer-only for isolation
    if (!user.projectId) {
      setSessionCookie(c, sessionToken, expiresAt);
      setRefreshCookie(c, refreshToken, refreshExpiresAt);
    }
    void dispatchWebhooks(c.env, user.projectId, 'user.signed_in', {
      id: user.id,
      email: user.email,
    });
    void writeAuditLog(
      c.env,
      'user.signed_in',
      {
        projectId: user.projectId,
        userId: user.id,
        ipAddress: c.req.header('CF-Connecting-IP') ?? null,
        userAgent: c.req.header('User-Agent') ?? null,
      },
      { email: user.email }
    );
    return c.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerified,
      },
      // Bearer token for server-to-server / console usage (cookies are
      // SameSite=Lax and do not travel cross-origin)
      sessionToken,
      refreshToken,
      expiresAt: expiresAt.toISOString(),
      refreshExpiresAt: refreshExpiresAt.toISOString(),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed';
    if (msg === 'EMAIL_NOT_VERIFIED')
      return c.json(
        {
          ok: false,
          code: 'EMAIL_NOT_VERIFIED',
          error:
            'Please verify your email before signing in. Check your inbox, or resend via POST /v1/verification/resend.',
        },
        403
      );
    if (msg === 'PASSWORD_CHANGE_REQUIRED')
      return c.json(
        {
          ok: false,
          code: 'PASSWORD_CHANGE_REQUIRED',
          error:
            'You must change your password before continuing. POST /v1/auth/change-password with your current default password.',
        },
        403
      );
    if (msg === 'INVALID_BOOTSTRAP_TOKEN')
      return c.json(
        {
          ok: false,
          code: 'INVALID_BOOTSTRAP_TOKEN',
          error: 'Invalid bootstrap token',
        },
        403
      );
    if (msg === 'EMAIL_NOT_ALLOWED_FOR_BOOTSTRAP')
      return c.json(
        {
          ok: false,
          code: 'EMAIL_NOT_ALLOWED',
          error: 'Email not allowed for bootstrap',
        },
        403
      );
    if (msg.startsWith('ACCOUNT_BLOCKED'))
      return c.json(
        { ok: false, code: 'ACCOUNT_BLOCKED', error: 'Account blocked' },
        403
      );
    return c.json({ ok: false, error: msg }, 401);
  }
});

// Complete a 2FA-enabled sign-in with a TOTP code or recovery code.
auth.post('/sign-in/2fa', zValidator('json', signIn2FASchema), async (c) => {
  const { challengeToken, code, recoveryCode } = c.req.valid('json');
  try {
    const result = await AuthService.complete2FASignIn(
      c.env,
      challengeToken,
      code,
      recoveryCode,
      requestMeta(c)
    );
    if (!result.user.projectId) {
      setSessionCookie(c, result.sessionToken, result.expiresAt);
      setRefreshCookie(c, result.refreshToken, result.refreshExpiresAt);
    }
    void dispatchWebhooks(c.env, result.user.projectId, 'user.signed_in', {
      id: result.user.id,
      email: result.user.email,
    });
    void writeAuditLog(
      c.env,
      'user.signed_in',
      {
        projectId: result.user.projectId,
        userId: result.user.id,
        ipAddress: c.req.header('CF-Connecting-IP') ?? null,
        userAgent: c.req.header('User-Agent') ?? null,
      },
      { email: result.user.email, method: '2fa' }
    );
    return c.json({
      ok: true,
      user: {
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        emailVerified: result.user.emailVerified,
      },
      sessionToken: result.sessionToken,
      refreshToken: result.refreshToken,
      expiresAt: result.expiresAt.toISOString(),
      refreshExpiresAt: result.refreshExpiresAt.toISOString(),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed';
    if (msg === 'INVALID_2FA_CODE')
      return c.json(
        { ok: false, code: 'INVALID_2FA_CODE', error: 'Invalid code' },
        401
      );
    return c.json({ ok: false, error: msg }, 400);
  }
});

// ── Refresh: rotate the 24h access token with the 7d refresh token ──
// Body { refreshToken } (SDK/mobile) or refresh cookie (browser platform).
// The SDK calls this automatically on 401, so active users never log out.
auth.post('/refresh', async (c) => {
  let bodyToken: string | undefined;
  try {
    const body = (await c.req.json()) as { refreshToken?: unknown };
    if (typeof body?.refreshToken === 'string') bodyToken = body.refreshToken;
  } catch {
    /* body-less cookie call */
  }
  const presented = getRefreshToken(c, bodyToken);
  if (!presented)
    return c.json({ ok: false, error: 'Refresh token required' }, 401);
  const result = await AuthService.refreshSession(
    c.env,
    presented,
    requestMeta(c)
  );
  if (!result)
    return c.json({ ok: false, error: 'Invalid or expired session' }, 401);
  // Platform browsers get fresh cookies; project SDKs use the Bearer pair.
  if (!result.user.projectId) {
    setSessionCookie(c, result.sessionToken, result.expiresAt);
    setRefreshCookie(c, result.refreshToken, result.refreshExpiresAt);
  }
  c.header('Cache-Control', 'no-store');
  return c.json({
    ok: true,
    user: {
      id: result.user.id,
      email: result.user.email,
      role: result.user.role,
      emailVerified: result.user.emailVerified,
    },
    sessionToken: result.sessionToken,
    refreshToken: result.refreshToken,
    expiresAt: result.expiresAt.toISOString(),
    refreshExpiresAt: result.refreshExpiresAt.toISOString(),
  });
});

auth.post('/sign-out', async (c) => {
  const token = getSessionToken(c);
  // Fallback: the access token may already have expired — allow revoking
  // the whole session via its refresh token (body or cookie).
  let refreshFallback: string | undefined;
  if (!token) {
    try {
      const body = (await c.req.json()) as { refreshToken?: unknown };
      if (typeof body?.refreshToken === 'string')
        refreshFallback = body.refreshToken;
    } catch {
      /* ignore */
    }
    if (!refreshFallback) refreshFallback = getRefreshToken(c);
  }
  // Fetch session before deletion to decide cookie handling (platform vs project isolation)
  let sessionData: Awaited<ReturnType<typeof AuthService.getSession>> | null =
    null;
  if (refreshFallback && !token) {
    await AuthService.signOutByRefresh(c.env, refreshFallback);
  }
  if (token) {
    sessionData = await AuthService.getSession(c.env, token, requestMeta(c));
    await AuthService.signOut(c.env, token);
    if (sessionData) {
      void writeAuditLog(c.env, 'user.signed_out', {
        projectId: sessionData.user.projectId,
        userId: sessionData.user.id,
        ipAddress: c.req.header('CF-Connecting-IP') ?? null,
        userAgent: c.req.header('User-Agent') ?? null,
      });
    }
  }
  // Per-platform isolation: only clear the host-only platform cookie when the session was platform (projectId null).
  // Project users use Bearer tokens stored per-origin — clearing the shared platform cookie would log out the dashboard and other platforms.
  const isPlatformLogout = !sessionData || sessionData.user.projectId == null;
  if (isPlatformLogout) {
    clearSessionCookie(c);
  }
  return c.json({ ok: true });
});

auth.get('/session', async (c) => {
  const token = getSessionToken(c);
  if (!token) return c.json({ ok: false, error: 'No session' }, 401);
  const data = await AuthService.getSession(c.env, token, requestMeta(c));
  if (!data) return c.json({ ok: false, error: 'Invalid session' }, 401);
  const projectId = await resolveProjectId(c);
  if (
    projectId === 'INVALID' ||
    (projectId && projectId !== data.session.projectId)
  ) {
    return c.json(
      { ok: false, error: 'Session does not belong to this project' },
      403
    );
  }
  c.header('Cache-Control', 'no-store');
  return c.json({
    ok: true,
    user: {
      id: data.user.id,
      email: data.user.email,
      name:
        data.user.firstName ||
        data.user.username ||
        data.user.email ||
        'Member',
      username: data.user.username ?? null,
      avatarUrl: data.user.avatarUrl ?? null,
      bio: data.user.bio ?? null,
      role: data.user.role,
      emailVerified: data.user.emailVerified,
      mustChangePassword:
        (data.user as unknown as { mustChangePassword?: boolean })
          .mustChangePassword ?? false,
    },
    session: { id: data.session.id, expiresAt: data.session.expiresAt },
  });
});

auth.get('/user', async (c) => {
  const token = getSessionToken(c);
  if (!token) return c.json({ ok: false, error: 'No session' }, 401);
  const data = await AuthService.getSession(c.env, token, requestMeta(c));
  if (!data) return c.json({ ok: false, error: 'Invalid session' }, 401);
  return c.json({ ok: true, user: sanitizeUser(data.user) });
});

// ── Force password change (for mustChangePassword flag, no session required) ──
auth.post('/password/force-change', async (c) => {
  const body = (await c.req
    .json<{
      email?: string;
      oldPassword?: string;
      newPassword?: string;
      projectId?: string;
    }>()
    .catch(() => ({}))) as {
    email?: string;
    oldPassword?: string;
    newPassword?: string;
    projectId?: string;
  };
  const email = body.email?.trim();
  const oldPassword = body.oldPassword;
  const newPassword = body.newPassword;
  if (!email || !oldPassword || !newPassword) {
    return c.json(
      { ok: false, error: 'email, oldPassword, newPassword required' },
      400
    );
  }
  try {
    await AuthService.forcePasswordChange(
      c.env as unknown as { DB: D1Database },
      { email, oldPassword, newPassword, projectId: body.projectId ?? null }
    );
    return c.json({
      ok: true,
      message: 'Password updated — please sign in again.',
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed';
    if (msg === 'PASSWORD_CHANGE_NOT_REQUIRED')
      return c.json(
        { ok: false, code: 'PASSWORD_CHANGE_NOT_REQUIRED', error: msg },
        400
      );
    return c.json({ ok: false, error: msg }, 400);
  }
});

export default auth;
