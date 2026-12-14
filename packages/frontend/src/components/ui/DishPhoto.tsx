import { useState } from 'react';
import '../../styles/components/meal.css';

interface DishPhotoProps {
  url?: string | null;
  name: string;
  className?: string;
}

/** A dish's photo, or its first letter on paper when there is none (or it fails to load). */
export default function DishPhoto({ url, name, className }: DishPhotoProps) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return (
      <img
        className={className}
        src={url}
        alt=''
        loading='lazy'
        onError={() => setBroken(true)}
      />
    );
  }
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '?';
  return (
    <div
      className={[className, 'dish-letter'].filter(Boolean).join(' ')}
      aria-hidden='true'
    >
      {letter}
    </div>
  );
}
