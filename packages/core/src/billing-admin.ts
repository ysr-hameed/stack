import type { Invoice, Plan, RefundRequest, Subscription } from './billing.js';
import { SlyxupError } from './errors.js';
import { DEFAULT_BILLING_API_URL, normalizeApiUrl } from './urls.js';

export interface BillingPlanInput {
  name: string;
  amount: number;
  currency?: string;
  interval?: 'month' | 'year';
  trialDays?: number;
  features?: string[];
  isPopular?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  paddlePriceId?: string;
  paddleTestPriceId?: string;
  paddleLivePriceId?: string;
}
export interface ManagedBillingPlan extends Plan {
  projectId: string;
  isActive: boolean;
  sortOrder: number;
}
export interface AccessGrant {
  id: string;
  projectId: string;
  userId: string;
  planId: string;
  environment: 'test' | 'live';
  startsAt: string;
  expiresAt: string;
  revokedAt: string | null;
  reason: string;
  createdBy: string;
  createdAt: string;
}
export interface AccessGrantInput {
  userId: string;
  planId: string;
  expiresAt: string;
  startsAt?: string;
  reason: string;
}
export interface CouponInput {
  code: string;
  type: 'percentage' | 'flat';
  amount: number;
  currency?: string;
  maxRedemptions?: number;
  perUserLimit?: number;
  planIds?: string[];
  userIds?: string[];
  expiresAt?: string;
}
export interface ManagedCoupon extends Omit<CouponInput, 'expiresAt'> {
  id: string;
  projectId: string;
  environment: 'test' | 'live';
  expiresAt: string | null;
  isActive: boolean;
  reservedCount?: number;
}
export interface BillingStatistics {
  subscribers: {
    total: number;
    paying: number;
    active: number;
    trialing: number;
    past_due: number;
    paused: number;
    canceled: number;
  };
  revenue: {
    byCurrency: Record<string, number>;
    paidCount: number;
    invoiceCount: number;
  };
  mrr: { byCurrency: Record<string, number> };
  plans: {
    planId: string;
    name: string;
    amount: number;
    currency: string;
    interval: string;
    isActive: boolean;
    subscribers: number;
  }[];
}
export interface CustomerBillingDetails {
  userId: string;
  subscriptions: Subscription[];
  invoices: Invoice[];
  grants: AccessGrant[];
}

/** Server-only management. Use one instance per project; never ship its secret in browser bundles. */
export class BillingAdminClient {
  readonly apiUrl: string;
  readonly projectId: string;
  readonly #secretKey: string;
  readonly #pending = new Map<string, Promise<unknown>>();
  constructor(options: {
    secretKey: string;
    projectId: string;
    apiUrl?: string;
  }) {
    if (typeof window !== 'undefined')
      throw new Error(
        'BillingAdminClient is server-only. Keep secret keys out of browser code.'
      );
    if (!options.secretKey.startsWith('sk_') || !options.projectId)
      throw new Error('Project ID and secret key are required');
    this.apiUrl = normalizeApiUrl(options.apiUrl ?? DEFAULT_BILLING_API_URL);
    const url = new URL(this.apiUrl);
    if (
      url.protocol !== 'https:' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      throw new Error('Secret keys require HTTPS');
    this.projectId = options.projectId;
    this.#secretKey = options.secretKey;
  }
  private async request<T>(
    path: string,
    method = 'GET',
    body?: unknown
  ): Promise<T> {
    const url = new URL(`${this.apiUrl}${path}`);
    url.searchParams.set('projectId', this.projectId);
    const execute = async () => {
      const response = await fetch(url.toString(), {
        method,
        credentials: 'omit',
        signal: AbortSignal.timeout(30000),
        headers: {
          'X-Secret-Key': this.#secretKey,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json()) as T & { error?: string };
      if (!response.ok)
        throw new SlyxupError(
          data.error || 'Billing management request failed',
          response.status,
          'billing_admin_error'
        );
      return data;
    };
    if (method !== 'GET') return execute();
    const existing = this.#pending.get(url.toString());
    if (existing) return existing as Promise<T>;
    const pending = execute().finally(() =>
      this.#pending.delete(url.toString())
    );
    this.#pending.set(url.toString(), pending);
    return pending;
  }
  async listPlans() {
    return (
      await this.request<{ plans: ManagedBillingPlan[] }>('/v1/admin/plans')
    ).plans;
  }
  async createPlan(input: BillingPlanInput) {
    return (
      await this.request<{ plan: ManagedBillingPlan }>(
        '/v1/admin/plans',
        'POST',
        { ...input, projectId: this.projectId }
      )
    ).plan;
  }
  async updatePlan(id: string, input: Partial<BillingPlanInput>) {
    return (
      await this.request<{ plan: ManagedBillingPlan }>(
        `/v1/admin/plans/${encodeURIComponent(id)}`,
        'PATCH',
        input
      )
    ).plan;
  }
  async archivePlan(id: string) {
    return (
      await this.request<{ plan: ManagedBillingPlan }>(
        `/v1/admin/plans/${encodeURIComponent(id)}`,
        'DELETE'
      )
    ).plan;
  }
  async syncPlan(id: string) {
    return this.request<{
      plan: ManagedBillingPlan;
      environment: 'test' | 'live';
    }>(`/v1/admin/plans/${encodeURIComponent(id)}/sync`, 'POST');
  }
  async getStats() {
    return (
      await this.request<{ stats: BillingStatistics }>('/v1/billing/stats')
    ).stats;
  }
  async getCustomer(userId: string) {
    return this.request<CustomerBillingDetails>(
      `/v1/admin/customers/${encodeURIComponent(userId)}`
    );
  }
  async listCoupons() {
    return (
      await this.request<{ coupons: ManagedCoupon[] }>('/v1/admin/coupons')
    ).coupons;
  }
  async createCoupon(input: CouponInput) {
    return (
      await this.request<{ coupon: ManagedCoupon }>(
        '/v1/admin/coupons',
        'POST',
        { ...input, projectId: this.projectId }
      )
    ).coupon;
  }
  async archiveCoupon(id: string) {
    await this.request(`/v1/admin/coupons/${encodeURIComponent(id)}`, 'DELETE');
  }
  async listGrants(userId?: string) {
    return (
      await this.request<{ grants: AccessGrant[] }>(
        `/v1/admin/grants${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`
      )
    ).grants;
  }
  async grantAccess(input: AccessGrantInput) {
    return (
      await this.request<{ grant: AccessGrant }>('/v1/admin/grants', 'POST', {
        ...input,
        projectId: this.projectId,
      })
    ).grant;
  }
  async revokeGrant(id: string) {
    return (
      await this.request<{ grant: AccessGrant }>(
        `/v1/admin/grants/${encodeURIComponent(id)}`,
        'DELETE'
      )
    ).grant;
  }
  async listRefunds() {
    return (
      await this.request<{ refunds: RefundRequest[] }>('/v1/admin/refunds')
    ).refunds;
  }
  async reviewRefund(id: string, decision: 'approve' | 'reject', note: string) {
    return this.request<{
      refund: RefundRequest;
      subscriptionCanceled?: boolean;
    }>(`/v1/admin/refunds/${encodeURIComponent(id)}/${decision}`, 'POST', {
      note,
    });
  }
}
