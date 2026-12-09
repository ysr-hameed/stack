import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { plans } from '../lib/schema';
import type { Env } from '../middleware/auth';
import {
  resolveProjectEnvironment,
  selectPlanPrice,
} from '../services/paddle-config';

/** Deduplicated SHA256 helper — same logic as auth/lib/crypto sha256Hex, inlined to avoid cross-worker import. */
async function sha256HexLocal(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ── Resolve publishable key → projectId via AUTH_DB, with HTTP fallback ──
async function resolveProjectFromKey(
  authDb: D1Database | undefined,
  publishableKey: string,
  authUrl?: string
): Promise<string | null> {
  try {
    const hashedKey = await sha256HexLocal(publishableKey.trim());
    const row = authDb
      ? await authDb
          .prepare(
            'SELECT k.project_id FROM api_keys k JOIN projects p ON p.id = k.project_id WHERE k.hashed_key = ? AND k.type = ? AND (k.expires_at IS NULL OR k.expires_at > ?) AND k.environment = p.environment LIMIT 1'
          )
          .bind(hashedKey, 'publishable', Math.floor(Date.now() / 1000))
          .first<{ project_id: string }>()
      : null;
    if (row?.project_id) return row.project_id;
  } catch {
    // AUTH_DB may not have auth tables in local dev — fall through to HTTP
  }

  // Fallback: query auth Worker over HTTP (works for local dev with separate D1 instances)
  // SECURITY: Use POST with header/body to avoid leaking key via URL query logs.
  if (authUrl) {
    try {
      const res = await fetch(`${authUrl}/v1/key/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Publishable-Key': publishableKey,
        },
        body: JSON.stringify({ key: publishableKey }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        projectId?: string;
      };
      if (res.ok && data.ok && data.projectId) return data.projectId;
    } catch {
      // auth Worker not reachable
    }
  }
  return null;
}

// ── Public: list active plans for a project (no auth required).
// Plans are public-facing product info; requiring auth here would break
// pre-login plan selection in the SDK checkout flow. ──
const app = new Hono<{ Bindings: Env['Bindings'] }>();

app.get('/', async (c) => {
  let projectId = c.req.query('projectId');

  // If no projectId, try to resolve from X-Publishable-Key header
  if (!projectId || projectId.trim() === '') {
    const pubKey = c.req.header('X-Publishable-Key');
    if (pubKey) {
      projectId =
        (await resolveProjectFromKey(c.env.AUTH_DB, pubKey, c.env.AUTH_URL)) ??
        undefined;
    }
  }

  if (!projectId || projectId.trim() === '') {
    // In test/local (localhost or X-Environment: test), return empty list instead of 400
    // so the UI doesn't show an error when projectId is not yet available (e.g. during loading)
    const origin = c.req.header('Origin') ?? '';
    const isTest =
      c.req.header('X-Environment') === 'test' ||
      origin.includes('localhost') ||
      origin.includes('127.0.0.1');
    if (isTest) {
      return c.json({ ok: true, plans: [] });
    }
    return c.json({ ok: false, error: 'projectId required' }, 400);
  }

  const environment = await resolveProjectEnvironment(c.env, projectId);

  const db = getDb(c.env);
  const list = await db
    .select()
    .from(plans)
    .where(and(eq(plans.projectId, projectId), eq(plans.isActive, true)))
    .orderBy(asc(plans.sortOrder))
    .all();

  try {
    return c.json({
      ok: true,
      plans: list.map((p) => ({
        id: p.id,
        name: p.name,
        paddlePriceId: selectPlanPrice(p, environment),
        amount: p.amount,
        currency: p.currency,
        interval: p.interval,
        trialDays: p.trialDays > 0 ? p.trialDays : null,
        features: p.features ?? [],
        isPopular: p.isPopular,
      })),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Paddle price is not configured';
    return c.json(
      { ok: false, code: 'PADDLE_PRICE_NOT_CONFIGURED', error: message },
      503
    );
  }
});

export default app;
