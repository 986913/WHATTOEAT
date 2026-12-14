import '../styles/components/GroceryListModal.css';
import { useState } from 'react';
import type { MealCardPlan } from '../types/plan';
import Button from './ui/Button';

const TYPE_LABELS: Record<number, string> = {
  1: 'Breakfast',
  2: 'Lunch',
  3: 'Dinner',
};

interface GroceryGroup {
  mealName: string;
  typeLabel: string;
  count: number;
  ingredients: { id: number; name: string }[];
}

function buildGroups(plans: MealCardPlan[]): GroceryGroup[] {
  const groups: GroceryGroup[] = [];
  const indexByMealId = new Map<number, number>();

  for (const p of plans) {
    if (!p.mealIngredients?.length) continue;
    if (p.mealId === null) continue;

    const existing = indexByMealId.get(p.mealId);
    if (existing !== undefined) {
      // Same meal appears again (e.g. same dinner on two different days)
      groups[existing].count += 1;
      continue;
    }

    indexByMealId.set(p.mealId, groups.length);
    groups.push({
      mealName: p.mealName || 'Unknown Meal',
      typeLabel: TYPE_LABELS[p.typeId] || '',
      count: 1,
      ingredients: p.mealIngredients,
    });
  }

  return groups;
}

function generateDownloadText(
  groups: GroceryGroup[],
  checked: Set<string>,
): string {
  const lines: string[] = ['Grocery Shopping List', '====================', ''];

  for (const g of groups) {
    const qty = g.count > 1 ? ` x${g.count}` : '';
    lines.push(`${g.mealName} (${g.typeLabel})${qty}`);
    lines.push(
      '-'.repeat(g.mealName.length + g.typeLabel.length + qty.length + 3),
    );
    for (const ing of g.ingredients) {
      const mark = checked.has(`${g.mealName}-${ing.id}`) ? 'x' : ' ';
      const ingQty = g.count > 1 ? ` x${g.count}` : '';
      lines.push(`  [${mark}] ${ing.name}${ingQty}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

interface GroceryListModalProps {
  plans: MealCardPlan[];
  onClose: () => void;
}

export default function GroceryListModal({
  plans,
  onClose,
}: GroceryListModalProps) {
  const groups = buildGroups(plans);
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const totalItems = groups.reduce((n, g) => n + g.ingredients.length, 0);
  const checkedCount = checked.size;

  const toggle = (key: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleDownload = () => {
    const text = generateDownloadText(groups, checked);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grocery-list.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (groups.length === 0) return null;

  return (
    <div className='gl-backdrop' onClick={onClose}>
      <div
        className='gl-modal'
        role='dialog'
        aria-modal='true'
        aria-labelledby='gl-title'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='gl-header'>
          <h2 id='gl-title'>Grocery list</h2>
          <button
            type='button'
            className='gl-close'
            aria-label='Close grocery list'
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <p className='gl-progress-text'>
          {checkedCount} of {totalItems} bought
        </p>

        <div className='gl-body'>
          {groups.map((g, gi) => (
            <section key={gi} className='gl-meal-group'>
              <h3 className='gl-meal-name'>{g.mealName}</h3>
              <div className='gl-meal-meta'>
                {[g.typeLabel, g.count > 1 ? `×${g.count}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <ul className='gl-items'>
                {g.ingredients.map((ing) => {
                  const key = `${g.mealName}-${ing.id}`;
                  const isChecked = checked.has(key);
                  return (
                    <li
                      key={key}
                      className={`gl-item${isChecked ? ' gl-item-checked' : ''}`}
                    >
                      <label>
                        <input
                          type='checkbox'
                          checked={isChecked}
                          onChange={() => toggle(key)}
                        />
                        <span className='gl-item-name'>{ing.name}</span>
                        {g.count > 1 && (
                          <span className='gl-item-qty'>×{g.count}</span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <div className='gl-footer'>
          <Button
            variant='quiet'
            onClick={handleDownload}
            disabled={checkedCount >= totalItems}
          >
            {checkedCount >= totalItems ? 'All bought' : 'Download list'}
          </Button>
          <Button variant='quiet' onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
