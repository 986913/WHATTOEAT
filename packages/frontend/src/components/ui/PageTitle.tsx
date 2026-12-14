import type { ReactNode } from 'react';
import '../../styles/components/ui.css';

interface PageTitleProps {
  title: string;
  /** drafts are set in italic */
  italic?: boolean;
  status?: ReactNode;
  actions?: ReactNode;
}

export default function PageTitle({
  title,
  italic,
  status,
  actions,
}: PageTitleProps) {
  return (
    <header className='ui-page-title'>
      <div>
        <h1 className={italic ? 'is-italic' : undefined}>{title}</h1>
        {status && <div className='ui-page-title-status'>{status}</div>}
      </div>
      {actions && <div className='ui-page-title-actions'>{actions}</div>}
    </header>
  );
}
