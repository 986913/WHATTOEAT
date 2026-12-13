import { useState } from 'react';

/**
 * Admin table thumbnail. Makes bad image URLs obvious: a missing URL and a URL
 * that fails to load each get their own marker. Click opens the full image.
 */
export default function MealThumb({ url, name }: { url?: string | null; name: string }) {
  const [broken, setBroken] = useState(false);

  if (!url) {
    return (
      <span className='meal-thumb meal-thumb-missing' title='No image URL'>
        No image
      </span>
    );
  }

  if (broken) {
    return (
      <a
        href={url}
        target='_blank'
        rel='noreferrer'
        className='meal-thumb meal-thumb-broken'
        title={`Image failed to load: ${url}`}
      >
        ⚠ Broken
      </a>
    );
  }

  return (
    <a href={url} target='_blank' rel='noreferrer' title={url}>
      <img
        className='meal-thumb'
        src={url}
        alt={name}
        loading='lazy'
        onError={() => setBroken(true)}
      />
    </a>
  );
}
