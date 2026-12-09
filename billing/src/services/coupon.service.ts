import { ApiError } from '../lib/http';
import type { Env } from '../middleware/auth';

/** A single SQLite write makes the capacity check and reservation indivisible. */
export async function reserveCoupon(
  env: Env['Bindings'],
  input: {
    code: string;
    projectId: string;
    environment: string;
    userId: string;
    planId: string;
    currency: string;
    checkoutIntentId: string;
  }
): Promise<string> {
  const code = input.code.trim().toUpperCase();
  const coupon = await env.DB.prepare(
    'SELECT id, paddle_discount_id FROM coupons WHERE project_id = ? AND environment = ? AND code = ?'
  )
    .bind(input.projectId, input.environment, code)
    .first<{ id: string; paddle_discount_id: string }>();
  if (!coupon)
    throw new ApiError(400, 'Coupon is unavailable for this checkout');
  const result = await env.DB.prepare(`
    INSERT INTO coupon_redemptions (id, coupon_id, user_id, checkout_intent_id, created_at)
    SELECT ?, c.id, ?, ?, ? FROM coupons c
    WHERE c.id = ? AND c.is_active = 1
      AND (c.expires_at IS NULL OR c.expires_at > ?)
      AND (c.type = 'percentage' OR c.currency = ?)
      AND (json_array_length(c.plan_ids) = 0 OR EXISTS (SELECT 1 FROM json_each(c.plan_ids) WHERE value = ?))
      AND (json_array_length(c.user_ids) = 0 OR EXISTS (SELECT 1 FROM json_each(c.user_ids) WHERE value = ?))
      AND (c.max_redemptions IS NULL OR (SELECT COUNT(*) FROM coupon_redemptions r WHERE r.coupon_id = c.id) < c.max_redemptions)
      AND (SELECT COUNT(*) FROM coupon_redemptions r WHERE r.coupon_id = c.id AND r.user_id = ?) < c.per_user_limit
    RETURNING id
  `)
    .bind(
      crypto.randomUUID(),
      input.userId,
      input.checkoutIntentId,
      Math.floor(Date.now() / 1000),
      coupon.id,
      Math.floor(Date.now() / 1000),
      input.currency,
      input.planId,
      input.userId,
      input.userId
    )
    .first();
  if (!result)
    throw new ApiError(
      409,
      'Coupon expired, ineligible, or usage limit reached'
    );
  return coupon.paddle_discount_id;
}
