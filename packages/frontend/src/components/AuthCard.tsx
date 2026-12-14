import React from 'react';
import Wordmark from './ui/Wordmark';

export default function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className='auth-card'>
      <div className='auth-header'>
        <Wordmark size='lg' />
        <h1 className='auth-title'>{title}</h1>
        {subtitle && <p className='auth-subtitle'>{subtitle}</p>}
      </div>

      {children}
    </div>
  );
}
