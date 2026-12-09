'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useScopedTheme } from '../lib/scoped-theme';
import { injectStyles } from '../styles';
import type { SlyxUpTheme } from '../theme';

export type DesignVariant = 'studio' | 'outline' | 'soft';
export interface AppearanceProps {
  children: ReactNode;
  /** Visual treatment shared by auth, account and billing components. */
  design?: DesignVariant;
  theme?: SlyxUpTheme;
  className?: string;
  style?: CSSProperties;
}

/** Scoped, editable design boundary. Nest boundaries to preview independent brands. */
export function Appearance({
  children,
  design = 'studio',
  theme,
  className = '',
  style,
}: AppearanceProps) {
  injectStyles();
  const ref = useScopedTheme<HTMLDivElement>(theme);
  return (
    <div
      ref={ref}
      className={`slyxup-root slx-appearance ${className}`}
      data-slyxup-design={design}
      style={style}
    >
      {children}
    </div>
  );
}
