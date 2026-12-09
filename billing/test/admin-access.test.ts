import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { type Env, requireAdmin } from '../src/middleware/auth';
import { createFullRefundAdjustment } from '../src/services/paddle.service';

const app = new Hono<Env>();
app.use('*', requireAdmin);
app.all('*', (c) => c.json({ ok: true, actor: c.get('userId') }));
const env = {
  AUTH_URL: 'https://auth.example.com',
  DB: { prepare: () => ({ bind: () => ({ first: async () => ({ project_id: 'project-a' }) }) }) },
} as unknown as Env['Bindings'];
afterEach(() => vi.unstubAllGlobals());

describe('billing management authorization', () => {
  it('denies an ordinary authenticated user without project membership', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ ok: false }, { status: 403 }));
    vi.stubGlobal('fetch', fetcher);
    const res = await app.request('/v1/admin/plans?projectId=project-a', { headers: { Authorization: 'Bearer session' } }, env);
    expect(res.status).toBe(403);
    expect(fetcher.mock.calls[0][0]).toBe('https://auth.example.com/v1/projects/project-a/billing-access');
  });
  it('authorizes a verified project administrator', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ok: true, projectId: 'project-a', userId: 'operator' })));
    const res = await app.request('/v1/admin/plans?projectId=project-a', { headers: { Authorization: 'Bearer session' } }, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
  it('uses stored resource ownership instead of the caller query', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ok: true, projectId: 'project-b' })));
    const res = await app.request('/v1/admin/plans/plan-a?projectId=project-b', { method: 'DELETE', headers: { 'X-Secret-Key': 'sk_other_project' } }, env);
    expect(res.status).toBe(403);
  });
  it('permits a project secret key for its own plan', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ok: true, projectId: 'project-a' })));
    const res = await app.request('/v1/admin/plans/plan-a', { method: 'DELETE', headers: { 'X-Secret-Key': 'sk_own_project' } }, env);
    expect(res.status).toBe(200);
  });
  it('rejects browser secret keys before contacting auth', async () => {
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    const res = await app.request('/v1/admin/plans?projectId=project-a', { headers: { 'X-Secret-Key': 'sk_browser', Origin: 'https://stack.slyxup.com' } }, env);
    expect(res.status).toBe(403); expect(fetcher).not.toHaveBeenCalled();
  });
  it('fails closed on authorization service failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));
    const res = await app.request('/v1/admin/plans?projectId=project-a', { headers: { Authorization: 'Bearer session' } }, env);
    expect(res.status).toBe(503);
  });
  it('does not allow sessions to list every project', async () => {
    const res = await app.request('/v1/admin/plans', { headers: { Authorization: 'Bearer session' } }, env);
    expect(res.status).toBe(400);
  });
});

describe('Paddle refund contract', () => {
  it('posts to adjustments with transaction attribution and preserves pending status', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: { status: 'completed', details: { line_items: [{ id: 'txnit_1' }] } } }))
      .mockResolvedValueOnce(Response.json({ data: { id: 'adj_1', status: 'pending_approval' } }));
    vi.stubGlobal('fetch', fetcher);
    const result = await createFullRefundAdjustment({ apiKey: 'test', environment: 'sandbox' }, 'txn_1', 'Customer request');
    expect(fetcher.mock.calls[1][0]).toBe('https://sandbox-api.paddle.com/adjustments');
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({ transaction_id: 'txn_1', action: 'refund' });
    expect(result.status).toBe('pending_approval');
  });
});
