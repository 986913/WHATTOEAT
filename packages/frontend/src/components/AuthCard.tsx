import React from 'react';
import Wordmark from './ui/Wordmark';

/** The form, drawn as a 3×5 recipe index card. */
export default function AuthCard({
  title,
  subtitle,
  marginNote,
  hasError = false,
  children,
}: {
  title: string;
  subtitle?: string;
  /** a handwritten note in the card's corner, e.g. "welcome back ☺" */
  marginNote?: string;
  /** marks the fields and adds a handwritten "try again?" note */
  hasError?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`auth-card${hasError ? ' auth-card--error' : ''}`}>
      <div className='auth-tape' aria-hidden='true' />
      <div className='auth-header'>
        <Wordmark size='sm' />
        <h1 className='auth-title'>{title}</h1>
        {subtitle && <p className='auth-subtitle'>{subtitle}</p>}
        {marginNote && !hasError && (
          <div className='auth-margin-note' aria-hidden='true'>
            {marginNote}
          </div>
        )}
        {hasError && (
          // decoration only: the real error is the role="alert" text in the form
          <div className='auth-margin-note auth-error-note' aria-hidden='true'>
            hmm, not quite — try again?
          </div>
        )}
      </div>

      {children}
    </div>
  );
}
