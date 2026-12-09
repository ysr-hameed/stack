import { Hono } from 'hono';

import { count, eq, sql } from 'drizzle-orm';
import { getDb } from '../lib/db';
import { invoices, plans, subscriptions } from '../lib/schema';
import type { Env } from '../middleware/auth';
import { requireAdmin } from '../middleware/auth';

// ── GET /v1/billing/stats?projectId= — project aggregates for the dashboard ──
// Only project owners/admins or project secret keys can read aggregates. They
// are computed from this worker's own D1 (plans/subscriptions/invoices).
const app = new Hono<{
  Bindings: Env['Bindings'];
  Variables: Env['Variables'];
}>();

app.use('*', requireAdmin);

app.get('/', async (c) => {
  const projectId = c.req.query('projectId');
  if (!projectId)
    return c.json({ ok: false, error: 'projectId required' }, 400);
  const db = getDb(c.env);

  const [subs, invs, planRows] = await Promise.all([
    db
      .select({
        planId: subscriptions.planId,
        status: subscriptions.status,
        quantity: count(),
      })
      .from(subscriptions)
      .where(eq(subscriptions.projectId, projectId))
      .groupBy(subscriptions.planId, subscriptions.status)
      .all(),
    db
      .select({
        amount: sql<number>`sum(${invoices.amount})`,
        quantity: count(),
        currency: invoices.currency,
        status: invoices.status,
      })
      .from(invoices)
      .where(eq(invoices.projectId, projectId))
      .groupBy(invoices.status, invoices.currency)
      .all(),
    db
      .select({
        id: plans.id,
        name: plans.name,
        amount: plans.amount,
        currency: plans.currency,
        interval: plans.interval,
        isActive: plans.isActive,
      })
      .from(plans)
      .where(eq(plans.projectId, projectId))
      .all(),
  ]);

  const byStatus: Record<string, number> = {
    active: 0,
    trialing: 0,
    past_due: 0,
    paused: 0,
    canceled: 0,
  };
  for (const s of subs) {
    if (s.status in byStatus) byStatus[s.status] += s.quantity;
    else byStatus[s.status] = (byStatus[s.status] ?? 0) + s.quantity;
  }
  let paying = 0;

  const planById = new Map(planRows.map((p) => [p.id, p]));
  const subsByPlan = new Map<string, number>();
  const mrrByCurrency: Record<string, number> = {};
  for (const s of subs) {
    if (s.status !== 'active') continue;
    subsByPlan.set(s.planId, (subsByPlan.get(s.planId) ?? 0) + s.quantity);
    const plan = planById.get(s.planId);
    if (!plan) continue;
    if (plan.amount > 0) paying += s.quantity;
    const monthly =
      plan.interval === 'year' ? Math.round(plan.amount / 12) : plan.amount;
    const cur = plan.currency || 'USD';
    mrrByCurrency[cur] = (mrrByCurrency[cur] ?? 0) + monthly * s.quantity;
  }

  const revenueByCurrency: Record<string, number> = {};
  let paidCount = 0;
  for (const inv of invs) {
    if (inv.status !== 'paid') continue;
    paidCount += inv.quantity;
    const cur = inv.currency || 'USD';
    revenueByCurrency[cur] = (revenueByCurrency[cur] ?? 0) + inv.amount;
  }

  return c.json({
    ok: true,
    stats: {
      subscribers: {
        ...byStatus,
        total: subs.reduce((total, row) => total + row.quantity, 0),
        paying,
      },
      revenue: {
        byCurrency: revenueByCurrency,
        paidCount,
        invoiceCount: invs.reduce((total, row) => total + row.quantity, 0),
      },
      mrr: { byCurrency: mrrByCurrency, estimated: true },
      plans: planRows.map((p) => ({
        planId: p.id,
        name: p.name,
        amount: p.amount,
        currency: p.currency,
        interval: p.interval,
        isActive: p.isActive,
        subscribers: subsByPlan.get(p.id) ?? 0,
      })),
    },
  });
});

export default app;
