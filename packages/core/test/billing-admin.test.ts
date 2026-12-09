import { afterEach, describe, expect, it, vi } from 'vitest';
import { BillingAdminClient } from '../src/billing-admin';
import { BillingClient } from '../src/billing';

afterEach(() => vi.unstubAllGlobals());
describe('server billing management', () => {
  it('refuses browser construction before exposing a key', () => {
    vi.stubGlobal('window', {});
    expect(() => new BillingAdminClient({ projectId: 'p', secretKey: 'sk_secret' })).toThrow(/server-only/);
  });
  it('does not send secrets through plaintext remote URLs', () => {
    expect(() => new BillingAdminClient({ projectId: 'p', secretKey: 'sk_secret', apiUrl: 'http://example.com' })).toThrow(/HTTPS/);
  });
  it('keeps credentials out of URLs/serialization and shares pending reads', async () => {
    const fetcher = vi.fn(async () => Response.json({ plans: [] })); vi.stubGlobal('fetch', fetcher);
    const client = new BillingAdminClient({ projectId: 'a&projectId=b', secretKey: 'sk_secret' });
    await Promise.all([client.listPlans(), client.listPlans()]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(new URL(fetcher.mock.calls[0][0]).searchParams.getAll('projectId')).toEqual(['a&projectId=b']);
    expect(fetcher.mock.calls[0][0]).not.toContain('sk_secret');
    expect(JSON.stringify(client)).not.toContain('sk_secret');
    expect(fetcher.mock.calls[0][1].credentials).toBe('omit');
    await client.listPlans(); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('does not retry or deduplicate mutations', async () => {
    const fetcher = vi.fn(async () => Response.json({ error: 'provider unavailable' }, { status: 502 })); vi.stubGlobal('fetch', fetcher);
    const client = new BillingAdminClient({ projectId: 'p', secretKey: 'sk_secret' });
    await expect(client.reviewRefund('refund', 'approve', 'Support reviewed')).rejects.toMatchObject({ status: 502 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('preserves pending refund approvals', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ refund: { status: 'approved' } }, { status: 202 })));
    const client = new BillingAdminClient({ projectId: 'p', secretKey: 'sk_secret' });
    expect((await client.reviewRefund('refund', 'approve', 'Reviewed')).refund.status).toBe('approved');
  });
  it('passes coupon codes to server checkout', async () => {
    const fetcher = vi.fn(async () => Response.json({ transactionId: 'txn_1', checkoutUrl: 'https://example.com' })); vi.stubGlobal('fetch', fetcher);
    await new BillingClient({ getToken: () => 'user' }).checkout('plan', { couponCode: 'WELCOME20', manualOpen: true });
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ couponCode: 'WELCOME20', planId: 'plan' });
  });
});
