import { beforeEach, describe, expect, it, vi } from 'vitest';
const { config } = vi.hoisted(() => ({ config: vi.fn() }));
vi.mock('../src/lib/api', () => ({ getBillingConfig: config }));
beforeEach(() => { vi.resetModules(); config.mockReset(); });
describe('checkout lifecycle', () => {
  it('initializes once, dispatches documented events and unsubscribes', async () => {
    config.mockResolvedValue({ ok: true, data: { environment: 'sandbox', clientToken: 'test_public' } });
    const initialize = vi.fn();
    window.Paddle = { Environment: { set: vi.fn() }, Initialize: initialize, Checkout: { open: vi.fn() } };
    const { ensurePaddle, onCheckoutResult } = await import('../src/lib/paddle');
    await Promise.all([ensurePaddle('project'), ensurePaddle('project')]);
    expect(initialize).toHaveBeenCalledTimes(1); expect(config).toHaveBeenCalledTimes(1);
    const listener = vi.fn(); const off = onCheckoutResult(listener);
    initialize.mock.calls[0][0].eventCallback({ name: 'checkout.completed' });
    off(); initialize.mock.calls[0][0].eventCallback({ name: 'checkout.closed' });
    expect(listener).toHaveBeenCalledTimes(1);
    await expect(ensurePaddle('different')).rejects.toThrow('switching projects');
  });
  it('allows retry after a failed config request', async () => {
    config.mockResolvedValueOnce({ ok: false, error: 'Temporary unavailable' }).mockResolvedValueOnce({ ok: true, data: { environment: 'sandbox', clientToken: 'test_public' } });
    window.Paddle = { Environment: { set: vi.fn() }, Initialize: vi.fn(), Checkout: { open: vi.fn() } };
    const { ensurePaddle } = await import('../src/lib/paddle');
    await expect(ensurePaddle('project')).rejects.toThrow('Temporary unavailable');
    await expect(ensurePaddle('project')).resolves.toBeUndefined();
  });
});
