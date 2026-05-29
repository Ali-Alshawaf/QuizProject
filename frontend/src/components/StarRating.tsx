import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar } from '@fortawesome/free-solid-svg-icons';

interface StarRatingProps {
  value: number | null;
  onChange?: (rating: number) => void;
}

export default function StarRating({ value, onChange }: StarRatingProps) {
  const [hovered, setHovered] = useState(0);
  const active = hovered || value || 0;
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          onClick={() => onChange?.(n)}
          onMouseEnter={() => onChange && setHovered(n)}
          onMouseLeave={() => onChange && setHovered(0)}
          aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
          style={{
            background: 'none', border: 'none',
            cursor: onChange ? 'pointer' : 'default',
            color: active >= n ? '#f59e0b' : 'var(--muted)',
            opacity: active >= n ? 1 : 0.3,
            padding: 0, fontSize: '.8rem', lineHeight: 1,
          }}
        >
          <FontAwesomeIcon icon={faStar} />
        </button>
      ))}
    </span>
  );
}
