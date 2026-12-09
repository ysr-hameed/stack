'use client';
import type { RefundRequest } from '@slyxup/core';
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useBilling } from '../react/hooks/useBilling';
import type { SlyxUpTheme } from '../theme';
import { Appearance, type DesignVariant } from './Appearance';

export interface RefundRequestFormProps {
  invoiceId: string;
  apiUrl?: string;
  title?: ReactNode;
  description?: ReactNode;
  reasonLabel?: string;
  submitLabel?: string;
  successMessage?: ReactNode;
  onRequested?: (refund: RefundRequest) => void;
  theme?: SlyxUpTheme;
  design?: DesignVariant;
  className?: string;
  style?: CSSProperties;
}
/** Requests review for the signed-in user's invoice; never claims a refund was completed. */
export function RefundRequestForm({
  invoiceId,
  apiUrl,
  title = 'Request a refund',
  description = 'Tell us what happened. Your request will be reviewed before any funds are returned.',
  reasonLabel = 'Reason for your request',
  submitLabel = 'Submit for review',
  successMessage = 'Your request was submitted for review.',
  onRequested,
  theme,
  design,
  className,
  style,
}: RefundRequestFormProps) {
  const { client } = useBilling(apiUrl);
  const id = useId();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const generation = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: changing the target invoice resets the form
  useEffect(() => {
    generation.current += 1;
    setBusy(false);
    setSubmitted(false);
    setError('');
    setReason('');
    return () => {
      generation.current += 1;
    };
  }, [invoiceId]);
  return (
    <Appearance
      theme={theme}
      design={design}
      className={className}
      style={style}
    >
      <form
        className="slx-settings-section"
        aria-labelledby={`${id}-title`}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || submitted) return;
          const requestGeneration = generation.current;
          setBusy(true);
          setError('');
          try {
            const refund = await client.requestRefund(invoiceId, reason);
            if (generation.current !== requestGeneration) return;
            setSubmitted(true);
            onRequested?.(refund);
          } catch (failure) {
            if (generation.current !== requestGeneration) return;
            setError(
              failure instanceof Error
                ? failure.message
                : 'Unable to request a refund'
            );
          } finally {
            if (generation.current === requestGeneration) setBusy(false);
          }
        }}
      >
        <header>
          <h2 id={`${id}-title`}>{title}</h2>
          <p>{description}</p>
        </header>
        {submitted ? (
          <output>{successMessage}</output>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <label className="slx-label" htmlFor={id}>
              {reasonLabel}
            </label>
            <textarea
              id={id}
              className="slx-input"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={10}
              maxLength={1000}
              required
              rows={4}
              style={{
                height: 'auto',
                minHeight: 112,
                resize: 'vertical',
                padding: 12,
              }}
            />
            {error && (
              <p
                role="alert"
                style={{ color: 'var(--slx-danger)', fontSize: 13 }}
              >
                {error}
              </p>
            )}
            <button
              type="submit"
              className="slx-btn"
              disabled={busy || !invoiceId}
            >
              {busy ? 'Submitting…' : submitLabel}
            </button>
          </div>
        )}
      </form>
    </Appearance>
  );
}
