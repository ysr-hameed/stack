import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SlyxupClient } from '@slyxup/core';
import { AuthContext } from '../src/react/context/auth-context';
import { ForgotPassword } from '../src/components/ForgotPassword/ForgotPassword';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe('ForgotPassword project routing and failures', () => {
  it('uses the provider client and does not claim delivery on a failed request', async () => {
    const client = new SlyxupClient({ apiUrl: 'https://example.invalid', publishableKey: 'pk_project' });
    const forgot = vi.spyOn(client.auth, 'forgotPassword').mockRejectedValue(new Error('Rate limited'));
    render(<AuthContext.Provider value={{ client, isLoaded: true, isSignedIn: false, user: null, userId: null, sessionId: null, sessionExpiresAt: null, sessionToken: null, reload: async () => {} }}><ForgotPassword /></AuthContext.Provider>);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'test@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await waitFor(() => expect(forgot).toHaveBeenCalledWith('test@example.com'));
    expect((await screen.findByRole('alert')).textContent).toContain('Unable to send');
    expect(screen.queryByText('Check your email')).toBeNull();
    forgot.mockResolvedValue({ ok: true });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Check your email')).toBeTruthy();
  });
});
