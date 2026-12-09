'use client';

import {
  BillingClient,
  DEFAULT_BILLING_API_URL,
  SlyxupClient,
  type SlyxupClientOptions,
} from '@slyxup/core';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AuthContext, type AuthContextValue } from '../context/auth-context';

export interface SlyxUpProviderProps {
  publishableKey?: string;
  apiUrl?: string;
  billingApiUrl?: string;
  tokenStorage?: SlyxupClientOptions['tokenStorage'];
  children: ReactNode;
}

function resolveEnvKey(): string | undefined {
  try {
    const env = (
      globalThis as unknown as {
        process?: { env?: Record<string, string | undefined> };
      }
    )?.process?.env;
    if (env) {
      return (
        env.NEXT_PUBLIC_SLYXUP_PUBLISHABLE_KEY ??
        env.VITE_SLYXUP_PUBLISHABLE_KEY ??
        env.REACT_APP_SLYXUP_PUBLISHABLE_KEY ??
        env.EXPO_PUBLIC_SLYXUP_PUBLISHABLE_KEY ??
        env.SLYXUP_PUBLISHABLE_KEY ??
        env.PLASMO_PUBLIC_SLYXUP_PUBLISHABLE_KEY ??
        undefined
      );
    }
  } catch {}
  return undefined;
}

function resolveEnvApiUrl(): string | undefined {
  try {
    const env = (
      globalThis as unknown as {
        process?: { env?: Record<string, string | undefined> };
      }
    )?.process?.env;
    if (env) {
      return (
        env.NEXT_PUBLIC_SLYXUP_API_URL ??
        env.VITE_SLYXUP_API_URL ??
        env.REACT_APP_SLYXUP_API_URL ??
        env.EXPO_PUBLIC_SLYXUP_API_URL ??
        env.SLYXUP_API_URL ??
        undefined
      );
    }
  } catch {}
  return undefined;
}

function resolveEnvBillingUrl(): string | undefined {
  try {
    const env = (
      globalThis as unknown as {
        process?: { env?: Record<string, string | undefined> };
      }
    )?.process?.env;
    if (env) {
      return (
        env.NEXT_PUBLIC_SLYXUP_BILLING_URL ??
        env.VITE_SLYXUP_BILLING_URL ??
        env.REACT_APP_SLYXUP_BILLING_URL ??
        env.EXPO_PUBLIC_SLYXUP_BILLING_URL ??
        env.SLYXUP_BILLING_URL
      );
    }
  } catch {}
  return undefined;
}

export function SlyxUpProvider({
  publishableKey,
  apiUrl,
  billingApiUrl,
  tokenStorage,
  children,
}: SlyxUpProviderProps) {
  const resolvedKey = publishableKey ?? resolveEnvKey();
  const [oauthChallenge, setOAuthChallenge] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const resolvedApiUrl = apiUrl ?? resolveEnvApiUrl();
  const resolvedBillingApiUrl =
    billingApiUrl ?? resolveEnvBillingUrl() ?? DEFAULT_BILLING_API_URL;
  const client = useMemo(() => {
    if (!resolvedKey && typeof window !== 'undefined') {
      console.warn(
        '[SlyxUp] No publishableKey provided. Tried NEXT_PUBLIC_SLYXUP_PUBLISHABLE_KEY, VITE_SLYXUP_PUBLISHABLE_KEY, REACT_APP_SLYXUP_PUBLISHABLE_KEY, EXPO_PUBLIC_SLYXUP_PUBLISHABLE_KEY, SLYXUP_PUBLISHABLE_KEY. Set one in .env.local or pass publishableKey prop.'
      );
    }
    return new SlyxupClient({
      publishableKey: resolvedKey ?? 'pk_missing',
      apiUrl: resolvedApiUrl,
      tokenStorage,
    });
  }, [resolvedKey, resolvedApiUrl, tokenStorage]);

  const [state, setState] = useState<{
    isLoaded: boolean;
    isSignedIn: boolean;
    user: AuthContextValue['user'];
    sessionId: string | null;
    sessionExpiresAt: string | null;
  }>({
    isLoaded: false,
    isSignedIn: false,
    user: null,
    sessionId: null,
    sessionExpiresAt: null,
  });

  const reload = useCallback(async () => {
    try {
      const oauth = await client.auth.completeOAuth();
      if (oauth && 'challengeToken' in oauth)
        setOAuthChallenge(oauth.challengeToken);
      if (
        client.publishableKey &&
        client.publishableKey !== 'pk_missing' &&
        !client.getToken() &&
        !client.getRefreshToken()
      ) {
        setState({
          isLoaded: true,
          isSignedIn: false,
          user: null,
          sessionId: null,
          sessionExpiresAt: null,
        });
        return;
      }
      const res = await client.sessions.get();
      const profile =
        res.profile ?? (await client.users.me().catch(() => null))?.user;
      setAuthError(null);
      const sessionUser = res.user;
      setState({
        isLoaded: true,
        isSignedIn: true,
        user: profile ?? {
          id: sessionUser.id,
          projectId: null,
          email: sessionUser.email,
          emailVerified: false,
          username: sessionUser.username ?? null,
          firstName: sessionUser.name ?? null,
          lastName: null,
          avatarUrl: sessionUser.avatarUrl ?? null,
          twoFactorEnabled: false,
          preferences: null,
          createdAt: '',
          updatedAt: '',
          bio: sessionUser.bio ?? null,
        },
        sessionId: res.session.id,
        sessionExpiresAt: res.session.expiresAt,
      });
    } catch (error) {
      if (
        !(
          error &&
          typeof error === 'object' &&
          'status' in error &&
          error.status === 401
        )
      )
        setAuthError(
          error instanceof Error ? error.message : 'Unable to load session'
        );
      setState((s) => ({
        ...s,
        isLoaded: true,
        isSignedIn: false,
        user: null,
        sessionId: null,
        sessionExpiresAt: null,
      }));
    }
  }, [client]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Auto-refresh session state every 5 minutes
  useEffect(() => {
    const t = setInterval(() => void reload(), 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [reload]);

  const billingClient = useMemo(
    () =>
      new BillingClient({
        apiUrl: resolvedBillingApiUrl,
        publishableKey: client.publishableKey,
        getToken: () => client.getToken(),
      }),
    [client, resolvedBillingApiUrl]
  );
  const value: AuthContextValue = {
    billingClient,
    resetSession: () => {
      setAuthError(null);
      setState({
        isLoaded: true,
        isSignedIn: false,
        user: null,
        sessionId: null,
        sessionExpiresAt: null,
      });
    },
    client,
    billingApiUrl: resolvedBillingApiUrl,
    oauthChallenge,
    authError,
    clearOAuthChallenge: () => setOAuthChallenge(null),
    ...state,
    userId: state.user?.id ?? null,
    sessionToken: client.getToken() ?? null,
    reload,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
