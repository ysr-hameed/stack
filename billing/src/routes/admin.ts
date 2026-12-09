import { zValidator } from '@hono/zod-validator';
import { asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { notFound } from '../lib/http';
import { plans } from '../lib/schema';
import type { Env } from '../middleware/auth';
import { requireAdmin } from '../middleware/auth';
import { planCreateSchema, planUpdateSchema } from '../schemas/billing';
import {
  getPaddleConfig,
  resolveProjectEnvironment,
} from '../services/paddle-config';
import {
  createPaddlePrice,
  createPaddleProduct,
  getPaddlePrice,
  lockPaddlePriceQuantity,
} from '../services/paddle.service';

// ── /v1/admin/plans — CRUD guarded by BILLING_ADMIN_SECRET bearer token ──
const app = new Hono<Env>();

app.use('*', requireAdmin);

/** GET /v1/admin/plans?projectId= */
app.get('/', async (c) => {
  const projectId = c.req.query('projectId');
  const db = getDb(c.env);
  const list = await db
    .select()
    .from(plans)
    .where(projectId ? eq(plans.projectId, projectId) : undefined)
    .orderBy(asc(plans.sortOrder))
    .all();
  return c.json({ ok: true, plans: list });
});

/** POST /v1/admin/plans — auto-creates product + price in Paddle */
app.post('/', zValidator('json', planCreateSchema), async (c) => {
  const body = c.req.valid('json');
  const db = getDb(c.env);

  let paddlePriceId = body.paddlePriceId;
  const environment =
    c.get('environment') ??
    (await resolveProjectEnvironment(c.env, body.projectId));
  let paddleTestPriceId = body.paddleTestPriceId;
  let paddleLivePriceId = body.paddleLivePriceId;

  // If no paddlePriceId provided, create product + price in Paddle automatically
  if (!paddlePriceId) {
    try {
      const config = getPaddleConfig(c.env, environment);
      const product = await createPaddleProduct(config, body.name);
      const price = await createPaddlePrice(
        config,
        product.id,
        body.amount,
        body.currency,
        body.interval,
        body.trialDays
      );
      paddlePriceId = price.id;
      if (environment === 'live') paddleLivePriceId = price.id;
      else paddleTestPriceId = price.id;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[admin] Paddle create failed:', msg);
      return c.json({ ok: false, error: `Paddle error: ${msg}` }, 502);
    }
  }

  if (environment === 'live') paddleLivePriceId ||= paddlePriceId;
  else paddleTestPriceId ||= paddlePriceId;

  const created = await db
    .insert(plans)
    .values({
      ...body,
      paddlePriceId,
      paddleTestPriceId,
      paddleLivePriceId,
    })
    .returning()
    .get();
  return c.json({ ok: true, plan: created }, 201);
});

/** PATCH /v1/admin/plans/:id */
app.patch('/:id', zValidator('json', planUpdateSchema), async (c) => {
  const id = c.req.param('id');
  const body = c.req.valid('json');
  const db = getDb(c.env);
  const current = await db.select().from(plans).where(eq(plans.id, id)).get();
  if (!current) throw notFound('Plan not found');
  let providerPrice: {
    paddleLivePriceId?: string;
    paddleTestPriceId?: string;
  } = {};
  const changesCheckoutTerms = (
    ['name', 'amount', 'currency', 'interval', 'trialDays'] as const
  ).some(
    (field) => body[field] !== undefined && body[field] !== current[field]
  );
  if (changesCheckoutTerms) {
    const next = { ...current, ...body };
    const environment =
      c.get('environment') ??
      (await resolveProjectEnvironment(c.env, current.projectId));
    const config = getPaddleConfig(c.env, environment);
    const product = await createPaddleProduct(config, next.name);
    const price = await createPaddlePrice(
      config,
      product.id,
      next.amount,
      next.currency,
      next.interval as 'month' | 'year',
      next.trialDays
    );
    providerPrice =
      environment === 'live'
        ? { paddleLivePriceId: price.id }
        : { paddleTestPriceId: price.id };
  }
  const updated = await db
    .update(plans)
    .set({ ...body, ...providerPrice, updatedAt: new Date() })
    .where(eq(plans.id, id))
    .returning()
    .get();
  if (!updated) throw notFound('Plan not found');
  return c.json({ ok: true, plan: updated });
});

/** POST /v1/admin/plans/:id/sync — create a Paddle product/price for the
 * project's current test/live mode and store the environment-specific price. */
app.post('/:id/sync', async (c) => {
  const id = c.req.param('id');
  const db = getDb(c.env);
  const plan = await db.select().from(plans).where(eq(plans.id, id)).get();
  if (!plan) throw notFound('Plan not found');
  try {
    const environment =
      c.get('environment') ??
      (await resolveProjectEnvironment(c.env, plan.projectId));
    const config = getPaddleConfig(c.env, environment);
    const product = await createPaddleProduct(config, plan.name);
    const price = await createPaddlePrice(
      config,
      product.id,
      plan.amount,
      plan.currency,
      plan.interval as 'month' | 'year',
      plan.trialDays
    );
    const updated = await db
      .update(plans)
      .set(
        environment === 'live'
          ? { paddleLivePriceId: price.id, updatedAt: new Date() }
          : { paddleTestPriceId: price.id, updatedAt: new Date() }
      )
      .where(eq(plans.id, id))
      .returning()
      .get();
    return c.json({ ok: true, environment, plan: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Paddle sync failed';
    return c.json({ ok: false, error: message }, 502);
  }
});

/** POST /v1/admin/plans/:id/lock-quantity — remove the checkout quantity
 * stepper from every Paddle price on this plan by locking each to exactly 1.
 * Subscriptions are single-seat: buyers must never multiply their bill.
 * Prices created by sync already ship locked; this repairs older prices.
 * When Paddle refuses to patch a price (immutable), the response flags it
 * with `needsResync: true` — run POST /v1/admin/plans/:id/sync to mint a
 * locked replacement instead. */
app.post('/:id/lock-quantity', async (c) => {
  const id = c.req.param('id');
  const db = getDb(c.env);
  const plan = await db.select().from(plans).where(eq(plans.id, id)).get();
  if (!plan) throw notFound('Plan not found');
  const environment =
    c.get('environment') ??
    (await resolveProjectEnvironment(c.env, plan.projectId));
  const config = getPaddleConfig(c.env, environment);
  const priceIds = [
    ...new Set(
      [
        plan.paddlePriceId,
        plan.paddleTestPriceId,
        plan.paddleLivePriceId,
      ].filter((v): v is string => !!v)
    ),
  ];
  const results = [];
  for (const priceId of priceIds) {
    try {
      const before = await getPaddlePrice(config, priceId);
      if (before.quantity?.minimum === 1 && before.quantity?.maximum === 1) {
        results.push({ priceId, status: 'already_locked' as const });
        continue;
      }
      await lockPaddlePriceQuantity(config, priceId);
      results.push({ priceId, status: 'locked' as const });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(
        JSON.stringify({
          level: 'warn',
          msg: 'price_quantity_lock_failed',
          priceId,
          err: msg,
        })
      );
      results.push({
        priceId,
        status: 'needs_resync' as const,
        error: msg,
      });
    }
  }
  return c.json({ ok: true, environment, results });
});

/** DELETE /v1/admin/plans/:id — soft delete via isActive=false (keeps FK history) */
app.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const db = getDb(c.env);
  const deactivated = await db
    .update(plans)
    .set({ isActive: false, updatedAt: new Date() })
    .where(eq(plans.id, id))
    .returning()
    .get();
  if (!deactivated) throw notFound('Plan not found');
  return c.json({ ok: true, plan: deactivated });
});

export default app;
