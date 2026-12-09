'use client';
import { type CSSProperties, type ReactNode, useId } from 'react';
import type { SlyxUpTheme } from '../theme';
import { Appearance, type DesignVariant } from './Appearance';

export interface SettingsSectionProps {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  theme?: SlyxUpTheme;
  design?: DesignVariant;
  className?: string;
  style?: CSSProperties;
}
/** Composable settings surface; your application owns values and persistence. */
export function SettingsSection({
  title,
  description,
  children,
  footer,
  theme,
  design,
  className,
  style,
}: SettingsSectionProps) {
  const id = useId();
  return (
    <Appearance
      theme={theme}
      design={design}
      className={className}
      style={style}
    >
      <section aria-labelledby={id} className="slx-settings-section">
        <header>
          <h2 id={id}>{title}</h2>
          {description && <p>{description}</p>}
        </header>
        <div>{children}</div>
        {footer && <footer>{footer}</footer>}
      </section>
    </Appearance>
  );
}
export interface SettingsRowProps {
  title: ReactNode;
  description?: ReactNode;
  /** Optional input id links the title to your control. */
  htmlFor?: string;
  children: ReactNode;
  danger?: boolean;
}
export function SettingsRow({
  title,
  description,
  htmlFor,
  children,
  danger,
}: SettingsRowProps) {
  return (
    <div className={`slx-settings-row${danger ? ' is-danger' : ''}`}>
      <div>
        {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : <h3>{title}</h3>}
        {description && <p>{description}</p>}
      </div>
      <div className="slx-settings-control">{children}</div>
    </div>
  );
}
