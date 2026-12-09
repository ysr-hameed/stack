import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { accessGrants, invoices, subscriptions } from '../lib/schema';
import { type Env, requireAdmin } from '../middleware/auth';
import { resolveProjectEnvironment } from '../services/paddle-config';
const app = new Hono<Env>();
app.use('*', requireAdmin);
app.get('/:userId', async (c) => {
  const projectId = c.req.query('projectId');
  if (!projectId)
    return c.json({ ok: false, error: 'projectId required' }, 400);
  const userId = c.req.param('userId');
  const db = getDb(c.env);
  const environment =
    c.get('environment') ?? (await resolveProjectEnvironment(c.env, projectId));
  const [subscriptionRows, invoiceRows, grants] = await Promise.all([
    db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.projectId, projectId),
          eq(subscriptions.userId, userId)
        )
      )
      .orderBy(desc(subscriptions.createdAt))
      .limit(100),
    db
      .select()
      .from(invoices)
      .where(
        and(eq(invoices.projectId, projectId), eq(invoices.userId, userId))
      )
      .orderBy(desc(invoices.createdAt))
      .limit(100),
    db
      .select()
      .from(accessGrants)
      .where(
        and(
          eq(accessGrants.projectId, projectId),
          eq(accessGrants.userId, userId),
          eq(accessGrants.environment, environment)
        )
      )
      .orderBy(desc(accessGrants.createdAt))
      .limit(100),
  ]);
  return c.json({
    ok: true,
    userId,
    subscriptions: subscriptionRows,
    invoices: invoiceRows,
    grants,
  });
});
export default app;
