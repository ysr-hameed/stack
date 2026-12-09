import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { getDb } from '../lib/db';
import { coupons, plans } from '../lib/schema';
import { type Env, requireAdmin } from '../middleware/auth';
import {
  getPaddleConfig,
  resolveProjectEnvironment,
} from '../services/paddle-config';
import {
  archiveManagedDiscount,
  createManagedDiscount,
} from '../services/paddle.service';

const app = new Hono<Env>();
app.use('*', requireAdmin);
const input = z
  .object({
    projectId: z.string().min(1).max(100),
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{1,32}$/)
      .transform((code) => code.toUpperCase()),
    type: z.enum(['percentage', 'flat']),
    amount: z.number().int().positive().max(100000000),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    maxRedemptions: z.number().int().positive().max(1000000).optional(),
    perUserLimit: z.number().int().positive().max(100).default(1),
    planIds: z.array(z.string().min(1).max(100)).max(50).default([]),
    userIds: z.array(z.string().min(1).max(100)).max(50).default([]),
    expiresAt: z.iso.datetime().optional(),
  })
  .refine(
    (v) => (v.type === 'flat' ? !!v.currency : v.amount <= 100),
    'Percentage must be at most 100; flat discounts require currency'
  );
app.get('/', async (c) => {
  const projectId = c.req.query('projectId');
  if (!projectId)
    return c.json({ ok: false, error: 'projectId required' }, 400);
  const environment =
    c.get('environment') ?? (await resolveProjectEnvironment(c.env, projectId));
  const list = await getDb(c.env)
    .select({
      id: coupons.id,
      projectId: coupons.projectId,
      environment: coupons.environment,
      code: coupons.code,
      type: coupons.type,
      amount: coupons.amount,
      currency: coupons.currency,
      maxRedemptions: coupons.maxRedemptions,
      perUserLimit: coupons.perUserLimit,
      planIds: coupons.planIds,
      userIds: coupons.userIds,
      expiresAt: coupons.expiresAt,
      isActive: coupons.isActive,
      reservedCount: sql<number>`(select count(*) from coupon_redemptions r where r.coupon_id = ${coupons.id})`,
    })
    .from(coupons)
    .where(
      and(
        eq(coupons.projectId, projectId),
        eq(coupons.environment, environment)
      )
    )
    .orderBy(desc(coupons.createdAt))
    .limit(100);
  return c.json({ ok: true, coupons: list });
});
app.post('/', zValidator('json', input), async (c) => {
  const body = c.req.valid('json');
  if (body.expiresAt && new Date(body.expiresAt) <= new Date())
    return c.json({ ok: false, error: 'Expiry must be in the future' }, 400);
  const db = getDb(c.env);
  const environment =
    c.get('environment') ??
    (await resolveProjectEnvironment(c.env, body.projectId));
  const existing = await db
    .select({ id: coupons.id })
    .from(coupons)
    .where(
      and(
        eq(coupons.projectId, body.projectId),
        eq(coupons.environment, environment),
        eq(coupons.code, body.code)
      )
    )
    .get();
  if (existing)
    return c.json(
      { ok: false, error: 'Coupon code already exists in this environment' },
      409
    );
  if (body.planIds.length) {
    const selected = await db
      .select({ id: plans.id })
      .from(plans)
      .where(
        and(
          eq(plans.projectId, body.projectId),
          inArray(plans.id, body.planIds)
        )
      );
    if (selected.length !== new Set(body.planIds).size)
      return c.json(
        { ok: false, error: 'Every plan must belong to this project' },
        400
      );
  }
  const config = getPaddleConfig(c.env, environment);
  const discount = await createManagedDiscount(config, {
    ...body,
    description: `${body.projectId}: ${body.code}`,
  });
  try {
    const coupon = await db
      .insert(coupons)
      .values({
        ...body,
        environment,
        paddleDiscountId: discount.id,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      })
      .returning()
      .get();
    return c.json({ ok: true, coupon }, 201);
  } catch (error) {
    await archiveManagedDiscount(config, discount.id).catch(() => undefined);
    throw error;
  }
});
app.delete('/:id', async (c) => {
  const db = getDb(c.env);
  const coupon = await db
    .select()
    .from(coupons)
    .where(eq(coupons.id, c.req.param('id')))
    .get();
  if (!coupon) return c.json({ ok: false, error: 'Coupon not found' }, 404);
  // Stop local reservations first. Retrying a provider failure is safe.
  await db
    .update(coupons)
    .set({ isActive: false })
    .where(eq(coupons.id, coupon.id));
  await archiveManagedDiscount(
    getPaddleConfig(c.env, coupon.environment),
    coupon.paddleDiscountId
  );
  return c.json({ ok: true });
});
export default app;
