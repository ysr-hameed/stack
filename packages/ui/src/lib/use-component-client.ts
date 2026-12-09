import { DEFAULT_AUTH_API_URL, SlyxupClient } from '@slyxup/core';
import { useContext, useMemo } from 'react';
import { AuthContext } from '../react/context/auth-context';

/** Public auth forms can live inside a provider or use explicit standalone options. */
export function useComponentClient(apiUrl?: string, publishableKey?: string) {
  const context = useContext(AuthContext);
  const standalone = useMemo(
    () =>
      new SlyxupClient({
        apiUrl: apiUrl ?? DEFAULT_AUTH_API_URL,
        publishableKey,
      }),
    [apiUrl, publishableKey]
  );
  return apiUrl || publishableKey
    ? standalone
    : (context?.client ?? standalone);
}
