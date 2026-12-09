import { and, desc, eq, gt, isNull, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { accessGrants, plans, subscriptions } from '../lib/schema';
import type { Env } from '../middleware/auth';
import { requireUser } from '../middleware/auth';
import { resolveProjectEnvironment } from '../services/paddle-config';

const app = new Hono<{
  Bindings: Env['Bindings'];
  Variables: Env['Variables'];
}>();
app.use('*', requireUser);

// GET /v1/billing/entitlements?projectId= — has(feature) checks
app.get('/', async (c) => {
  const userId = c.get('userId');
  const projectId = c.req.query('projectId');
  if (!projectId)
    return c.json({ ok: false, error: 'projectId is required' }, 400);
  const db = getDb(c.env);
  const sub = projectId
    ? await db
        .select()
        .from(subscriptions)
        .where(
          and(
            eq(subscriptions.userId, userId),
            eq(subscriptions.projectId, projectId)
          )
        )
        .orderBy(desc(subscriptions.createdAt))
        .limit(1)
        .get()
    : null;
  let plan = null;
  if (sub) {
    plan = await db
      .select()
      .from(plans)
      .where(and(eq(plans.id, sub.planId), eq(plans.projectId, projectId)))
      .get();
  }
  const eligible =
    sub &&
    (sub.status === 'active' || sub.status === 'trialing') &&
    sub.currentPeriodEnd &&
    sub.currentPeriodEnd.getTime() > Date.now();
  const environment = await resolveProjectEnvironment(c.env, projectId);
  const grants = await db
    .select({ planId: accessGrants.planId, features: plans.features })
    .from(accessGrants)
    .innerJoin(plans, eq(plans.id, accessGrants.planId))
    .where(
      and(
        eq(accessGrants.projectId, projectId),
        eq(accessGrants.userId, userId),
        eq(accessGrants.environment, environment),
        isNull(accessGrants.revokedAt),
        lte(accessGrants.startsAt, new Date()),
        gt(accessGrants.expiresAt, new Date())
      )
    )
    .orderBy(desc(accessGrants.createdAt))
    .limit(100)
    .all();
  const features = [
    ...new Set([
      ...(eligible && plan ? plan.features : []),
      ...grants.flatMap((grant) => grant.features),
    ]),
  ];
  c.header('Cache-Control', 'no-store');
  return c.json({
    ok: true,
    planId: eligible
      ? (plan?.id ?? null)
      : (grants[0]?.planId ?? plan?.id ?? null),
    status: eligible
      ? sub.status
      : grants.length
        ? 'granted'
        : (sub?.status ?? 'none'),
    features,
  });
});

export default app;
