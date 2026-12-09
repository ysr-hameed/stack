import { Hono } from 'hono';

import { and, count, desc, eq, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { bodyLimit } from 'hono/body-limit';
import { timingSafeEqualStr } from '../lib/crypto';
import { getDb } from '../lib/db';
import {
  checkoutIntents,
  invoices,
  plans,
  refundRequests,
  subscriptions,
  webhookEvents,
} from '../lib/schema';
import {
  getPaddleConfig,
  getPaddleWebhookSecrets,
  verifyPaddleWebhookEnvironment,
} from '../services/paddle-config';
import {
  type PaddleConfig,
  getTransaction,
  verifyWebhookSignature,
} from '../services/paddle.service';

// ── POST /v1/webhooks/paddle — Paddle Billing notifications ──
// Configure in Paddle Dashboard > Developer tools > Notifications.
// Events handled: subscription.*, transaction.*, adjustment.updated

interface PaddleEvent<T = Record<string, unknown>> {
  event_id: string;
  event_type: string;
  occurred_at: string;
  data: T;
}

interface SubData {
  id: string;
  status?: string;
  customer_id?: string;
  items?: { price?: { id?: string }; quantity?: number }[];
  current_billing_period?: {
    starts_at?: string | null;
    ends_at?: string | null;
  };
  scheduled_change?: { action?: string | null } | null;
  custom_data?: {
    userId?: string;
    projectId?: string;
    planId?: string;
    checkoutIntentId?: string;
  } | null;
}

interface TxData {
  customer_id?: string;
  id: string;
  status?: string;
  subscription_id?: string | null;
  invoice_number?: string | null;
  billed_at?: string | null;
  details?: { totals?: { total?: string; currency_code?: string } };
  custom_data?: { userId?: string; projectId?: string; planId?: string } | null;
}

interface AdjustmentData {
  id?: string;
  action?: string;
  status?: string;
  transaction_id?: string;
}

const SUB_STATUSES = [
  'active',
  'trialing',
  'past_due',
  'paused',
  'canceled',
] as const;

function mapSubStatus(
  status: string | undefined
): (typeof SUB_STATUSES)[number] {
  if ((SUB_STATUSES as readonly string[]).includes(status ?? ''))
    return status as (typeof SUB_STATUSES)[number];
  // B14: Log unmapped statuses
  console.warn(
    JSON.stringify({
      level: 'warn',
      msg: 'Unknown Paddle subscription status mapped to past_due',
      raw_status: status,
    })
  );
  return 'past_due';
}

function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function applySubscriptionEvent(
  db: ReturnType<typeof getDb>,
  data: SubData,
  occurredAt: string,
  config: PaddleConfig,
  environment: 'test' | 'live'
): Promise<void> {
  const priceId = data.items?.[0]?.price?.id;
  // Subscriptions are single-seat (prices locked to quantity 1). A quantity
  // above 1 means the buyer used an unlocked price — flag it loudly instead
  // of silently recording a multiplied bill.
  for (const item of data.items ?? []) {
    if ((item.quantity ?? 1) > 1) {
      console.error(
        JSON.stringify({
          level: 'error',
          msg: 'subscription_quantity_above_one',
          subId: data.id,
          priceId: item.price?.id,
          quantity: item.quantity,
        })
      );
    }
  }
  if (!data.id || !priceId) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        msg: 'subscription webhook missing id/priceId',
        subId: data.id,
        priceId,
      })
    );
    return;
  }

  // Resolve plan by Paddle price id
  const plan = await db
    .select({ id: plans.id, projectId: plans.projectId })
    .from(plans)
    .where(
      and(
        or(
          eq(plans.paddlePriceId, priceId),
          eq(plans.paddleTestPriceId, priceId),
          eq(plans.paddleLivePriceId, priceId)
        ),
        data.custom_data?.planId
          ? eq(plans.id, data.custom_data.planId)
          : undefined
      )
    )
    .get();

  const existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.paddleSubscriptionId, data.id))
    .get();
  if (existing?.lastEventAt && existing.lastEventAt >= occurredAt) return;
  let intent = data.custom_data?.checkoutIntentId
    ? await db
        .select()
        .from(checkoutIntents)
        .where(eq(checkoutIntents.id, data.custom_data.checkoutIntentId))
        .get()
    : undefined;
  if (!existing) {
    if (!intent?.paddleTransactionId)
      throw new Error('Server checkout attribution is not ready');
    const transaction = await getTransaction(
      config,
      intent.paddleTransactionId
    );
    if (
      transaction.subscription_id !== data.id ||
      transaction.customer_id !== intent.paddleCustomerId ||
      !transaction.items?.some((item) => item.price.id === priceId)
    )
      throw new Error(
        'Subscription does not match the server-created transaction'
      );
    const claimed = await db
      .update(checkoutIntents)
      .set({ paddleSubscriptionId: data.id })
      .where(
        and(
          eq(checkoutIntents.id, intent.id),
          or(
            isNull(checkoutIntents.paddleSubscriptionId),
            eq(checkoutIntents.paddleSubscriptionId, data.id)
          )
        )
      )
      .returning();
    if (!claimed.length) throw new Error('Checkout attribution already used');
    intent = claimed[0];
  }

  // A client-supplied custom_data plan must match the actual paid price.
  if (
    !plan ||
    (data.custom_data?.projectId &&
      data.custom_data.projectId !== plan.projectId)
  ) {
    throw new Error(
      'Subscription price does not match the configured project plan'
    );
  }
  const userId = existing?.userId ?? intent?.userId;
  const projectId = plan.projectId;
  const planId = plan.id;
  if (
    intent &&
    (intent.projectId !== projectId ||
      intent.planId !== planId ||
      intent.paddleCustomerId !== data.customer_id)
  )
    throw new Error('Checkout plan/customer mismatch');
  if (
    existing &&
    (existing.projectId !== projectId ||
      (data.custom_data?.userId && data.custom_data.userId !== existing.userId))
  ) {
    throw new Error('Subscription identity cannot be reassigned');
  }
  if (!userId || !projectId || !planId) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        msg: 'subscription webhook could not attribute',
        subId: data.id,
        priceId,
        customData: data.custom_data,
        resolvedPlanId: plan?.id,
        resolvedProjectId: plan?.projectId,
        existingUserId: existing?.userId,
        existingProjectId: existing?.projectId,
        existingPlanId: existing?.planId,
      })
    );
    return; // unknown plan/user — ignore
  }

  const canceled = mapSubStatus(data.status) === 'canceled';
  const values = {
    paddleSubscriptionId: data.id,
    lastEventAt: occurredAt,
    paddleCustomerId: data.customer_id ?? null,
    userId,
    projectId,
    planId,
    environment,
    status: mapSubStatus(data.status),
    currentPeriodStart: parseDate(data.current_billing_period?.starts_at),
    currentPeriodEnd: parseDate(data.current_billing_period?.ends_at),
    cancelAtPeriodEnd: !canceled && data.scheduled_change?.action === 'cancel',
    canceledAt: canceled ? new Date() : null,
  };

  // B10: Preserve the earliest cancellation timestamp — don't overwrite an existing
  // canceledAt with null when a non-canceled event arrives later.
  const canceledAt =
    canceled || existing?.canceledAt
      ? (existing?.canceledAt ?? values.canceledAt)
      : null;

  // B3: Set updatedAt on conflict
  await db
    .insert(subscriptions)
    .values(values)
    .onConflictDoUpdate({
      target: subscriptions.paddleSubscriptionId,
      set: {
        paddleCustomerId: values.paddleCustomerId,
        userId: values.userId,
        projectId: values.projectId,
        planId: values.planId,
        environment: values.environment,
        status: values.status,
        currentPeriodStart: values.currentPeriodStart,
        currentPeriodEnd: values.currentPeriodEnd,
        cancelAtPeriodEnd: values.cancelAtPeriodEnd,
        canceledAt,
        lastEventAt: occurredAt,
        updatedAt: new Date(),
      },
      setWhere: or(
        isNull(subscriptions.lastEventAt),
        lt(subscriptions.lastEventAt, occurredAt)
      ),
    });
}

async function applyTransactionCompleted(
  db: ReturnType<typeof getDb>,
  data: TxData,
  occurredAt: string,
  environment: 'test' | 'live'
): Promise<void> {
  if (!data.id) return;
  const total = Number(data.details?.totals?.total ?? Number.NaN);
  if (!Number.isFinite(total)) return;

  let subscriptionId: string | undefined;
  const intent = await db
    .select()
    .from(checkoutIntents)
    .where(eq(checkoutIntents.paddleTransactionId, data.id))
    .get();
  const intentEnvironment = intent?.environment ?? null;
  let invoiceEnvironment: 'test' | 'live' | null =
    intentEnvironment ?? environment;
  let userId = intent?.userId;
  let projectId = intent?.projectId;
  if (intent && data.customer_id !== intent.paddleCustomerId)
    throw new Error('Transaction customer mismatch');
  if (intentEnvironment && intentEnvironment !== environment)
    throw new Error('Transaction environment mismatch');

  if (data.subscription_id) {
    const sub = await db
      .select({
        id: subscriptions.id,
        userId: subscriptions.userId,
        projectId: subscriptions.projectId,
        environment: subscriptions.environment,
      })
      .from(subscriptions)
      .where(eq(subscriptions.paddleSubscriptionId, data.subscription_id))
      .get();
    if (sub) {
      subscriptionId = sub.id;
      invoiceEnvironment ??= sub.environment;
      userId ??= sub.userId;
      projectId ??= sub.projectId;
    }
  }
  if (!userId || !projectId)
    throw new Error('Transaction attribution not ready');

  const paid = data.status === 'completed' || data.status === 'paid';
  // B3: Set updatedAt on conflict
  await db
    .insert(invoices)
    .values({
      paddleTransactionId: data.id,
      lastEventAt: occurredAt,
      subscriptionId: subscriptionId ?? null,
      environment: invoiceEnvironment,
      userId,
      projectId,
      amount: total,
      currency: (data.details?.totals?.currency_code ?? 'USD').toUpperCase(),
      status: paid ? 'paid' : 'pending',
      invoiceNumber: data.invoice_number ?? null,
      billedAt: parseDate(data.billed_at),
    })
    .onConflictDoUpdate({
      target: invoices.paddleTransactionId,
      set: {
        status: paid ? 'paid' : 'pending',
        invoiceNumber: data.invoice_number ?? null,
        billedAt: parseDate(data.billed_at),
        updatedAt: new Date(),
        lastEventAt: occurredAt,
      },
      setWhere: or(
        isNull(invoices.lastEventAt),
        lt(invoices.lastEventAt, occurredAt)
      ),
    });
}

// B4: Handle transaction.canceled — correct invoice status
async function applyTransactionCanceled(
  db: ReturnType<typeof getDb>,
  data: TxData,
  occurredAt: string,
  environment: 'test' | 'live'
): Promise<void> {
  if (!data.id) return;
  // Set invoice to pending if it was previously marked paid
  await db
    .update(invoices)
    .set({ status: 'pending', updatedAt: new Date(), lastEventAt: occurredAt })
    .where(
      and(
        eq(invoices.paddleTransactionId, data.id),
        eq(invoices.environment, environment),
        or(isNull(invoices.lastEventAt), lt(invoices.lastEventAt, occurredAt))
      )
    );
}

// B4: Handle transaction.partially_refunded
async function applyTransactionPartiallyRefunded(
  db: ReturnType<typeof getDb>,
  data: TxData,
  occurredAt: string,
  environment: 'test' | 'live'
): Promise<void> {
  if (!data.id) return;
  await db
    .update(invoices)
    .set({ status: 'refunded', updatedAt: new Date(), lastEventAt: occurredAt })
    .where(
      and(
        eq(invoices.paddleTransactionId, data.id),
        eq(invoices.environment, environment),
        or(isNull(invoices.lastEventAt), lt(invoices.lastEventAt, occurredAt))
      )
    );
}

async function applyAdjustment(
  db: ReturnType<typeof getDb>,
  data: AdjustmentData,
  occurredAt: string,
  environment: 'test' | 'live'
): Promise<void> {
  if (data.action !== 'refund' || !data.transaction_id) return;
  if (data.id && (data.status === 'approved' || data.status === 'rejected')) {
    await db
      .update(refundRequests)
      .set({
        status: data.status === 'approved' ? 'completed' : 'failed',
        refundedAt: data.status === 'approved' ? new Date(occurredAt) : null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(refundRequests.paddleAdjustmentId, data.id),
          eq(refundRequests.status, 'approved')
        )
      );
  }
  if (data.status !== 'approved') return;
  await db
    .update(invoices)
    .set({ status: 'refunded', updatedAt: new Date(), lastEventAt: occurredAt })
    .where(
      and(
        eq(invoices.paddleTransactionId, data.transaction_id),
        eq(invoices.environment, environment),
        or(isNull(invoices.lastEventAt), lt(invoices.lastEventAt, occurredAt))
      )
    );
}

const app = new Hono<{
  Bindings: Record<string, unknown> & {
    DB: D1Database;
    PADDLE_WEBHOOK_SECRET?: string;
    PADDLE_API_KEY?: string;
    PADDLE_ENVIRONMENT?: string;
    BILLING_ADMIN_SECRET?: string;
  };
}>();
app.use('/paddle', bodyLimit({ maxSize: 1024 * 1024 }));

// GET /v1/webhooks/status — check if webhooks have been received (diagnostic)
app.get('/status', async (c) => {
  const supplied = c.req.header('Authorization')?.replace(/^Bearer /, '');
  if (
    c.req.header('Origin') ||
    !supplied ||
    !c.env.BILLING_ADMIN_SECRET ||
    !timingSafeEqualStr(supplied, c.env.BILLING_ADMIN_SECRET)
  )
    return c.json({ ok: false, error: 'Forbidden' }, 403);
  c.header('Cache-Control', 'no-store');
  const db = getDb(c.env);
  const hasSecret = getPaddleWebhookSecrets(c.env).length > 0;
  const recentEvents = await db
    .select({
      eventType: webhookEvents.eventType,
      status: webhookEvents.status,
      occurredAt: webhookEvents.occurredAt,
    })
    .from(webhookEvents)
    .orderBy(desc(webhookEvents.occurredAt))
    .limit(5)
    .all();
  const totalEvents = await db
    .select({ count: count() })
    .from(webhookEvents)
    .get();
  return c.json({
    ok: true,
    webhookConfigured: hasSecret,
    totalEvents: totalEvents?.count ?? 0,
    recentEvents,
    webhookUrl: `${new URL(c.req.url).origin}/v1/webhooks/paddle`,
  });
});

app.post('/paddle', async (c) => {
  const secrets = getPaddleWebhookSecrets(c.env);
  if (!secrets.length)
    return c.json({ ok: false, error: 'Billing not configured' }, 501);

  const raw = await c.req.text();
  const environment = await verifyPaddleWebhookEnvironment(
    c.env,
    c.req.header('Paddle-Signature'),
    raw,
    verifyWebhookSignature
  );
  if (!environment)
    return c.json({ ok: false, error: 'signature mismatch' }, 401);

  let event: PaddleEvent;
  try {
    event = JSON.parse(raw) as PaddleEvent;
  } catch {
    return c.json({ ok: false, error: 'invalid JSON body' }, 400);
  }
  if (
    !event ||
    typeof event.event_id !== 'string' ||
    typeof event.event_type !== 'string' ||
    !parseDate(event.occurred_at) ||
    !event.data ||
    typeof event.data !== 'object'
  )
    return c.json({ ok: false, error: 'missing event fields' }, 400);

  const db = getDb(c.env);
  const occurredAt = new Date(event.occurred_at).toISOString();
  const leaseToken = crypto.randomUUID();
  const leaseUntil = new Date(Date.now() + 120000);

  // B6+B7: Idempotency guard — processedAt is NULL at insert, set only on success.
  // For duplicates: re-process failed events, skip completed ones.
  try {
    await db.insert(webhookEvents).values({
      paddleEventId: event.event_id,
      eventType: event.event_type,
      occurredAt: parseDate(event.occurred_at),
      payload: event as unknown as Record<string, unknown>,
      status: 'pending',
      leaseToken,
      leaseUntil,
    });
  } catch (e) {
    if (isUniqueConflict(e)) {
      // Duplicate event — check if it previously failed (allow reprocessing)
      const existing = await db
        .select({ status: webhookEvents.status })
        .from(webhookEvents)
        .where(eq(webhookEvents.paddleEventId, event.event_id))
        .get();
      if (existing?.status === 'completed') {
        return c.json({ ok: true, duplicate: true });
      }
      // Update existing failed event to pending for reprocessing
      const claimed = await db
        .update(webhookEvents)
        .set({ status: 'pending', processedAt: null, leaseToken, leaseUntil })
        .where(
          and(
            eq(webhookEvents.paddleEventId, event.event_id),
            or(
              eq(webhookEvents.status, 'failed'),
              and(
                eq(webhookEvents.status, 'pending'),
                or(
                  isNull(webhookEvents.leaseUntil),
                  lte(webhookEvents.leaseUntil, new Date())
                )
              )
            )
          )
        )
        .returning({ id: webhookEvents.id });
      if (!claimed.length)
        return c.json(
          { ok: false, error: 'Event processing is still pending' },
          503
        );
    } else {
      throw e;
    }
  }

  // B6: Processing errors are re-thrown so Paddle retries.
  // Only ack success. processedAt is set after processing (B7).
  try {
    if (event.event_type.startsWith('subscription.')) {
      const subData = event.data as unknown as SubData;
      // Preferred: checkout attribution. Fallback: stored subscription, then
      // plan (recurring/ migrated events carry no custom_data). Throw only
      // when nothing resolves — never process an unattributed subscription.
      let projectId = subData.custom_data?.projectId ?? null;
      if (!projectId && typeof subData.id === 'string') {
        const stored = await db
          .select({ projectId: subscriptions.projectId })
          .from(subscriptions)
          .where(eq(subscriptions.paddleSubscriptionId, subData.id))
          .get();
        projectId = stored?.projectId ?? null;
      }
      if (!projectId) {
        const priceId = subData.items?.[0]?.price?.id;
        if (priceId) {
          const planRow = await db
            .select({ projectId: plans.projectId })
            .from(plans)
            .where(
              or(
                eq(plans.paddlePriceId, priceId),
                eq(plans.paddleTestPriceId, priceId),
                eq(plans.paddleLivePriceId, priceId)
              )
            )
            .get();
          projectId = planRow?.projectId ?? null;
        }
      }
      if (!projectId)
        throw new Error('Subscription project attribution missing');
      const config = getPaddleConfig(c.env, environment);
      const intentId = subData.custom_data?.checkoutIntentId;
      if (intentId) {
        const intent = await db
          .select({ environment: checkoutIntents.environment })
          .from(checkoutIntents)
          .where(eq(checkoutIntents.id, intentId))
          .get();
        if (intent?.environment && intent.environment !== environment)
          throw new Error('Webhook environment does not match checkout');
      }
      await applySubscriptionEvent(
        db,
        event.data as unknown as SubData,
        occurredAt,
        config,
        environment
      );
    } else if (
      event.event_type === 'transaction.completed' ||
      event.event_type === 'transaction.paid'
    ) {
      await applyTransactionCompleted(
        db,
        event.data as unknown as TxData,
        occurredAt,
        environment
      );
    } else if (event.event_type === 'adjustment.updated') {
      await applyAdjustment(
        db,
        event.data as AdjustmentData,
        occurredAt,
        environment
      );
    } else if (event.event_type === 'transaction.canceled') {
      // B4
      await applyTransactionCanceled(
        db,
        event.data as unknown as TxData,
        occurredAt,
        environment
      );
    } else if (event.event_type === 'transaction.partially_refunded') {
      // B4
      await applyTransactionPartiallyRefunded(
        db,
        event.data as unknown as TxData,
        occurredAt,
        environment
      );
    }

    // B6+B7: Mark as completed only after successful processing
    await db
      .update(webhookEvents)
      .set({
        processedAt: new Date(),
        status: 'completed',
        leaseUntil: null,
        leaseToken: null,
      })
      .where(
        and(
          eq(webhookEvents.paddleEventId, event.event_id),
          eq(webhookEvents.leaseToken, leaseToken)
        )
      );
  } catch (error) {
    await db
      .update(webhookEvents)
      .set({
        status: 'failed',
        processedAt: null,
        leaseUntil: null,
        leaseToken: null,
      })
      .where(
        and(
          eq(webhookEvents.paddleEventId, event.event_id),
          eq(webhookEvents.leaseToken, leaseToken)
        )
      );
    throw error;
  }

  return c.json({ ok: true });
});

export default app;

function isUniqueConflict(error: unknown): boolean {
  let cause = error;
  for (let depth = 0; cause instanceof Error && depth < 5; depth++) {
    if (cause.message.includes('UNIQUE constraint failed')) return true;
    cause = cause.cause;
  }
  return false;
}
