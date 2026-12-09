import { create } from 'zustand';
import {
  type ApiUser,
  signIn as apiSignIn,
  signOut as apiSignOut,
  clearCredentials,
  currentUser,
  getToken,
} from '../lib/api';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}
interface AuthState {
  user: SessionUser | null;
  ready: boolean;
  error: string | null;
  login: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<{ ok: boolean; error?: string }>;
  hydrate: () => Promise<void>;
}
function sessionUser(user: ApiUser | undefined): SessionUser | null {
  if (!user?.id || !user.email) return null;
  return {
    id: user.id,
    email: user.email,
    name:
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      user.name ||
      user.email,
  };
}
// A request that began before a login/logout must not replace the newer state.
let revision = 0;
let hydration: Promise<void> | null = null;
export const useAuth = create<AuthState>((set) => ({
  user: null,
  ready: false,
  error: null,
  hydrate: () => {
    if (hydration) return hydration;
    const started = revision;
    set({ ready: false, error: null });
    hydration = (async () => {
      // Identity is always checked with the server, never trusted from cached JSON.
      localStorage.removeItem('slyxup_admin_user');
      if (!getToken()) {
        set({ user: null, ready: true });
        return;
      }
      const me = await currentUser();
      if (started !== revision) return;
      if (me.ok) {
        const user = sessionUser(me.data.user);
        set({
          user,
          ready: true,
          error: user
            ? null
            : 'The server returned an incomplete account. Please sign in again.',
        });
      } else if (me.status === 401) {
        clearCredentials();
        set({ user: null, ready: true, error: null });
      } else {
        // Preserve credentials on network/server errors so retry can recover.
        set({ user: null, ready: true, error: me.error });
      }
    })().finally(() => {
      hydration = null;
    });
    return hydration;
  },
  login: async (email, password) => {
    const started = ++revision;
    const result = await apiSignIn(email.trim(), password);
    if (!result.ok) return result;
    const me = await currentUser();
    if (started !== revision)
      return { ok: false, error: 'Sign-in was superseded. Please try again.' };
    if (!me.ok) return { ok: false, error: me.error };
    const user = sessionUser(me.data.user);
    if (!user)
      return {
        ok: false,
        error: 'Unable to verify your account. Please retry.',
      };
    set({ user, ready: true, error: null });
    return { ok: true };
  },
  logout: async () => {
    ++revision;
    const result = await apiSignOut();
    if (!result.ok) return result;
    localStorage.removeItem('slyxup_admin_user');
    set({ user: null, ready: true, error: null });
    return { ok: true };
  },
}));
