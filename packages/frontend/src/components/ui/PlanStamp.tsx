import '../../styles/components/ui.css';

interface PlanStampProps {
  /** edited weeks are still planned: the saved plan stands under the changes */
  state: 'draft' | 'planned';
}

/** Saved or not, stamped like ink in a kitchen notebook. */
export default function PlanStamp({ state }: PlanStampProps) {
  return (
    <span className={`stamp stamp--${state}`}>
      {state === 'draft' ? 'Draft · not saved' : '✓ Planned'}
    </span>
  );
}
