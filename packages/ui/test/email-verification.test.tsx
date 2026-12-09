import React, { StrictMode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SlyxupClient } from '@slyxup/core';
import { AuthContext } from '../src/react/context/auth-context';
import { EmailVerification } from '../src/components/EmailVerification/EmailVerification';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('does not consume verification on mount, verifies once on click and continues explicitly', async () => {
  const client = new SlyxupClient({ apiUrl: 'https://example.invalid', publishableKey: 'pk_project' });
  const verify = vi.spyOn(client.auth, 'verifyEmail').mockResolvedValue({ ok: true });
  const success = vi.fn();
  render(<StrictMode><AuthContext.Provider value={{ client, isLoaded: true, isSignedIn: false, user: null, userId: null, sessionId: null, sessionExpiresAt: null, sessionToken: null, reload: async () => {} }}><EmailVerification token="single-use" onSuccess={success} /></AuthContext.Provider></StrictMode>);
  expect(verify).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeTruthy();
  expect(verify).toHaveBeenCalledExactlyOnceWith('single-use');
  expect(success).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(success).toHaveBeenCalledTimes(1);
});
