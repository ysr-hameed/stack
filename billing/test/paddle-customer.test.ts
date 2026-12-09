import { afterEach, expect, it, vi } from 'vitest';
import { createPaddleCustomer, findPaddleCustomerByEmail } from '../src/services/paddle.service';

const config = { apiKey: 'test', environment: 'sandbox' as const };
afterEach(() => vi.unstubAllGlobals());

it('reads the customer array returned by Paddle', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'ctm_existing', email: 'user@example.com' }] }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  expect(await findPaddleCustomerByEmail(config, 'user@example.com')).toMatchObject({ id: 'ctm_existing' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('reuses the customer ID from a duplicate-email conflict', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'customer_already_exists', detail: 'Customer email conflicts with existing customer ID ctm_existing.' } }), { status: 409 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: 'ctm_existing', email: 'user@example.com' } }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  expect(await createPaddleCustomer(config, 'user@example.com')).toMatchObject({ id: 'ctm_existing' });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
