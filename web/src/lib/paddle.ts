/**
 * Paddle.js v2 (overlay checkout) bootstrap.
 * Loads the script once, initializes with the billing worker's client token,
 * and opens the overlay for a prepared transaction id.
 */
import { getBillingConfig } from './api';

type PaddleCheckoutEvent =
  | { name: 'checkout.completed'; transactionId?: string }
  | { name: 'checkout.closed'; transactionId?: string }
  | { name: 'checkout.error'; error?: unknown };

type PaddleGlobal = {
  Environment: { set: (env: 'sandbox' | 'production') => void };
  Initialize: (opts: {
    token: string;
    eventCallback: (event: PaddleCheckoutEvent) => void;
  }) => void;
  Checkout: {
    open: (opts: {
      transactionId: string;
      settings?: Record<string, unknown>;
    }) => void;
  };
};

declare global {
  interface Window {
    Paddle?: PaddleGlobal;
  }
}

let initPromise: Promise<void> | null = null;
let initializedProject: string | undefined;
const listeners = new Set<(event: PaddleCheckoutEvent) => void>();

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Paddle) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      s.remove();
      reject(new Error('Failed to load Paddle.js'));
    };
    document.head.appendChild(s);
  });
}

/** Idempotent: load script + fetch client token + initialize. */
export async function ensurePaddle(projectId?: string): Promise<void> {
  if (initPromise) {
    if (projectId !== initializedProject)
      throw new Error('Reload checkout before switching projects.');
    return initPromise;
  }
  initializedProject = projectId;
  initPromise = (async () => {
    await loadScript();
    const r = await getBillingConfig(projectId);
    if (!r.ok) throw new Error(r.error);
    if (!window.Paddle)
      throw new Error('Paddle.js loaded but Paddle global missing');
    // Paddle allows one initialization per page.
    // Paddle.js defaults to PRODUCTION — set env explicitly BEFORE Initialize,
    // or test_ tokens get `invalid_client_token` from the live hosts.
    window.Paddle.Environment.set(
      r.data.environment === 'production' ? 'production' : 'sandbox'
    );
    window.Paddle.Initialize({
      token: r.data.clientToken,
      eventCallback: (event) => {
        for (const listener of listeners) listener(event);
      },
    });
  })().catch((error) => {
    initPromise = null;
    initializedProject = undefined;
    throw error;
  });
  return initPromise;
}

export function openCheckout(
  transactionId: string,
  settings?: Record<string, unknown>
) {
  if (!window.Paddle)
    throw new Error('Paddle not initialized — call ensurePaddle() first');
  window.Paddle.Checkout.open({
    transactionId,
    settings: { displayMode: 'overlay', ...(settings ?? {}) },
  });
}

export function onCheckoutResult(
  cb: (event: PaddleCheckoutEvent) => void
): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
