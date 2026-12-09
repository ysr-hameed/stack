'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { SlyxUpTheme } from '../theme';
import { Appearance } from './Appearance';
import { AUTH_PAGE_CSS } from './auth-page-styles';

export type AuthPageDesign = 'canvas' | 'atelier' | 'terminal';
export interface AuthPageProps {
  children: ReactNode;
  design?: AuthPageDesign;
  brand?: ReactNode;
  eyebrow?: ReactNode;
  heading?: ReactNode;
  description?: ReactNode;
  /** Replace the decorative composition with your own content. */
  illustration?: ReactNode;
  footer?: ReactNode;
  theme?: SlyxUpTheme;
  className?: string;
  style?: CSSProperties;
}

/** Responsive, scoped page composition. Supply any auth form as children. */
export function AuthPage({
  children,
  design = 'canvas',
  brand = 'Your workspace',
  eyebrow = 'A place for your next idea',
  heading = 'Make room for what’s next.',
  description = 'One account. Everything you’re building.',
  illustration,
  footer,
  theme,
  className = '',
  style,
}: AuthPageProps) {
  return (
    <Appearance
      theme={theme}
      className={`slx-auth-page ${className}`}
      style={style}
    >
      <style>{AUTH_PAGE_CSS}</style>
      <section className="slx-page-layout" data-page-design={design}>
        <aside className="slx-page-story">
          <div className="slx-page-brand">
            <span className="slx-page-mark" aria-hidden="true">
              ✳
            </span>
            {brand}
          </div>
          <div className="slx-page-copy">
            <p className="slx-page-eyebrow">{eyebrow}</p>
            <h2>{heading}</h2>
            <p className="slx-page-description">{description}</p>
          </div>
          {illustration ?? (
            <div className="slx-page-art" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          )}
          <div className="slx-page-story-footer">{footer}</div>
        </aside>
        <div className="slx-page-form">
          <div className="slx-page-form-inner">{children}</div>
        </div>
      </section>
    </Appearance>
  );
}
