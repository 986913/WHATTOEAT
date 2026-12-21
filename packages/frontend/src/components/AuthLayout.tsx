import React from 'react';
import NotebookPage, { NotebookVariant } from './auth/NotebookPage';

/** The auth frame: a notebook spread on a desk. Left page is decoration, right page holds the card. */
export default function AuthLayout({
  variant,
  children,
}: {
  variant: NotebookVariant;
  children: React.ReactNode;
}) {
  return (
    <div className='auth-desk'>
      <div className='auth-spread'>
        <NotebookPage variant={variant} />
        <div className='auth-right'>{children}</div>
      </div>
    </div>
  );
}
