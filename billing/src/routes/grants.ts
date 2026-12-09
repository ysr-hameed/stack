import { zValidator } from '@hono/zod-validator';
import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { getDb } from '../lib/db';
import { accessGrants, plans } from '../lib/schema';
import { type Env, requireAdmin } from '../middleware/auth';
import { resolveProjectEnvironment } from '../services/paddle-config';

const app = new Hono<Env>();
app.use('*', requireAdmin);
const input = z.object({
  projectId: z.string().min(1).max(100),
  userId: z.string().min(1).max(100),
  planId: z.string().min(1).max(100),
  startsAt: z.iso.datetime().optional(),
  expiresAt: z.iso.datetime(),
  reason: z.string().trim().min(3).max(1000),
});
app.get('/', async (c) => {
  const projectId = c.req.query('projectId');
  if (!projectId)
    return c.json({ ok: false, error: 'projectId required' }, 400);
  const userId = c.req.query('userId');
  const environment =
    c.get('environment') ?? (await resolveProjectEnvironment(c.env, projectId));
  const grants = await getDb(c.env)
    .select()
    .from(accessGrants)
    .where(
      and(
        eq(accessGrants.projectId, projectId),
        eq(accessGrants.environment, environment),
        userId ? eq(accessGrants.userId, userId) : undefined
      )
    )
    .orderBy(desc(accessGrants.createdAt))
    .limit(100);
  return c.json({ ok: true, grants });
});
app.post('/', zValidator('json', input), async (c) => {
  const body = c.req.valid('json');
  const startsAt = body.startsAt ? new Date(body.startsAt) : new Date();
  const expiresAt = new Date(body.expiresAt);
  if (
    expiresAt <= startsAt ||
    expiresAt <= new Date() ||
    expiresAt.getTime() - startsAt.getTime() > 366 * 86400000
  )
    return c.json(
      {
        ok: false,
        error: 'Grant must expire after its start, within 366 days',
      },
      400
    );
  const db = getDb(c.env);
  const plan = await db
    .select({ id: plans.id })
    .from(plans)
    .where(
      and(
        eq(plans.id, body.planId),
        eq(plans.projectId, body.projectId),
        eq(plans.isActive, true)
      )
    )
    .get();
  if (!plan)
    return c.json({ ok: false, error: 'Active project plan not found' }, 404);
  const environment =
    c.get('environment') ??
    (await resolveProjectEnvironment(c.env, body.projectId));
  const grant = await db
    .insert(accessGrants)
    .values({
      ...body,
      startsAt,
      expiresAt,
      environment,
      createdBy: c.get('userId'),
    })
    .returning()
    .get();
  return c.json({ ok: true, grant }, 201);
});
app.delete('/:id', async (c) => {
  const grant = await getDb(c.env)
    .update(accessGrants)
    .set({ revokedAt: new Date() })
    .where(eq(accessGrants.id, c.req.param('id')))
    .returning()
    .get();
  if (!grant) return c.json({ ok: false, error: 'Grant not found' }, 404);
  return c.json({ ok: true, grant });
});
export default app;
