import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SlyxUpProvider } from '../src/react/provider/SlyxUpProvider';
import { useAuth } from '../src/react/hooks/useAuth';
import { useAuthContext } from '../src/react/context/auth-context';
function Probe() {
  const auth = useAuth(); const context = useAuthContext();
  return <><span>{auth.isLoaded ? (auth.isSignedIn ? 'signed in' : 'signed out') : 'loading'}</span><button onClick={() => void auth.signIn({ email: 'test@example.com', password: 'long-password' })}>Login</button><button onClick={() => void auth.signOut()}>Logout</button><span>{context.user?.email}</span></>;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('uses no anonymous probes, one hydration read, and no post-logout reload', async () => {
  const profile = { id:'u', projectId:'p', email:'test@example.com', emailVerified:true, firstName:null, lastName:null, username:null, avatarUrl:null, twoFactorEnabled:false, preferences:null, createdAt:'', updatedAt:'' };
  const fetcher = vi.fn(async (url: string) => Response.json(url.endsWith('/sign-in') ? { ok:true, user:profile, sessionToken:'access', refreshToken:'refresh' } : url.endsWith('/session') ? { ok:true, user:profile, profile, session:{ id:'s', expiresAt:'2030-01-01' } } : { ok:true }));
  vi.stubGlobal('fetch', fetcher);
  render(<SlyxUpProvider apiUrl="https://example.invalid" publishableKey="pk_test"><Probe /></SlyxUpProvider>);
  await screen.findByText('signed out'); expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Login')); await screen.findByText('signed in');
  expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/v1/auth/sign-in','/v1/session']);
  fireEvent.click(screen.getByText('Logout')); await screen.findByText('signed out');
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
});
