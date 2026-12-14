import type { ReactNode } from 'react';
import '../../styles/components/ui.css';

interface ButtonProps {
  /** primary = the page's one accent action; quiet = everything else */
  variant: 'primary' | 'quiet';
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

export default function Button({
  variant,
  children,
  onClick,
  disabled,
  busy,
  type = 'button',
  className,
}: ButtonProps) {
  const cls = variant === 'primary' ? 'btn-primary-ink' : 'btn-quiet';
  return (
    <button
      type={type}
      className={`ui-btn ${cls}${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy ? 'true' : undefined}
    >
      {children}
      {busy && '…'}
    </button>
  );
}
