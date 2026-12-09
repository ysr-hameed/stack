import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RefundRequestForm } from '../src/components/RefundRequestForm';
import { CouponField } from '../src/components/CouponField';
const { requestRefund } = vi.hoisted(() => ({ requestRefund: vi.fn() }));
vi.mock('../src/react/hooks/useBilling', () => ({ useBilling: () => ({ client: { requestRefund } }) }));
beforeEach(() => { requestRefund.mockReset(); });
describe('billing actions', () => {
  it('does not submit on mount and reports review, not returned money', async () => {
    requestRefund.mockResolvedValue({ id: 'refund', status: 'pending' });
    const { container } = render(<RefundRequestForm invoiceId="invoice" />);
    expect(requestRefund).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason for your request'), { target: { value: 'The service did not fit our needs.' } });
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('submitted for review'));
    expect(requestRefund).toHaveBeenCalledWith('invoice', 'The service did not fit our needs.');
  });
  it('keeps provider failures visible without a success state', async () => {
    requestRefund.mockRejectedValue(new Error('Invoice is outside the refund window'));
    const { container } = render(<RefundRequestForm invoiceId="invoice" />);
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('outside the refund window'));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('ignores a previous invoice response after changing the target', async () => {
    let resolve!: (value: unknown) => void;
    requestRefund.mockReturnValue(new Promise(done => { resolve = done; }));
    const callback = vi.fn();
    const { container, rerender } = render(<RefundRequestForm invoiceId="old" onRequested={callback} />);
    fireEvent.submit(container.querySelector('form')!);
    rerender(<RefundRequestForm invoiceId="new" onRequested={callback} />);
    await act(async () => { resolve({ id: 'old-refund', status: 'pending' }); });
    expect(screen.queryByRole('status')).toBeNull();
    expect(callback).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Submit for review' }).hasAttribute('disabled')).toBe(false);
  });
  it('exposes accessible controlled coupon fields without validating locally', () => {
    const change = vi.fn(); render(<CouponField value="" onChange={change} error="Coupon expired" />);
    const input = screen.getByLabelText('Promo code'); fireEvent.change(input, { target: { value: 'WELCOME' } });
    expect(change).toHaveBeenCalledWith('WELCOME');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});
