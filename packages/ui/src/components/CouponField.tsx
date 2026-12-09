'use client';
import { type CSSProperties, type ReactNode, useId } from 'react';
import type { SlyxUpTheme } from '../theme';
import { Appearance, type DesignVariant } from './Appearance';
export interface CouponFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  disabled?: boolean;
  theme?: SlyxUpTheme;
  design?: DesignVariant;
  className?: string;
  style?: CSSProperties;
}
/** Controlled field; eligibility is validated by checkout, not a misleading local success badge. */
export function CouponField({
  value,
  onChange,
  label = 'Promo code',
  hint = 'Applied when you continue to checkout.',
  error,
  disabled,
  theme,
  design,
  className,
  style,
}: CouponFieldProps) {
  const id = useId();
  return (
    <Appearance
      theme={theme}
      design={design}
      className={className}
      style={style}
    >
      <div className="slx-field">
        <label htmlFor={id} className="slx-label">
          {label}
        </label>
        <input
          id={id}
          className="slx-input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={32}
          disabled={disabled}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={`${id}-hint`}
        />
        <p
          id={`${id}-hint`}
          role={error ? 'alert' : undefined}
          style={{
            margin: '8px 0 0',
            fontSize: 12,
            color: error ? 'var(--slx-danger)' : 'var(--slx-muted)',
          }}
        >
          {error || hint}
        </p>
      </div>
    </Appearance>
  );
}
