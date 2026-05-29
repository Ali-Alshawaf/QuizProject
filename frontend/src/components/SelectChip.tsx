import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faCheck } from '@fortawesome/free-solid-svg-icons';

export interface SelectOption {
  value: string | number;
  label: string;
}

interface DropdownPortalProps {
  anchorRef: React.RefObject<HTMLDivElement | null>;
  isRtl?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

function DropdownPortal({ anchorRef, isRtl, onClose, children }: DropdownPortalProps) {
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });

  const reposition = useCallback(() => {
    if (!anchorRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    setPos({ top: r.bottom + 6, left: isRtl ? r.right : r.left, width: r.width });
  }, [anchorRef, isRtl]);

  useLayoutEffect(() => { reposition(); }, [reposition]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleScroll = () => { reposition(); };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [anchorRef, onClose, reposition]);

  return createPortal(
    <div style={{
      position: 'fixed',
      top: pos.top,
      ...(isRtl ? { right: window.innerWidth - pos.left } : { left: pos.left }),
      minWidth: pos.width,
      background: 'var(--bg-surface)',
      border: '1.5px solid var(--border)',
      borderRadius: 10,
      boxShadow: '0 8px 24px rgba(79,93,192,.16), 0 2px 8px rgba(0,0,0,.07)',
      overflow: 'hidden',
      zIndex: 9999,
      animation: 'dropdownIn .15s cubic-bezier(.22,.68,0,1.2) both',
    }}>
      {children}
    </div>,
    document.body
  );
}

interface SelectChipProps {
  label: string;
  options: SelectOption[];
  value: string | number;
  onChange: (value: string) => void;
  isRtl?: boolean;
}

export function SelectChip({ label, options, value, onChange, isRtl }: SelectChipProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const current = options.find(o => String(o.value) === String(value));

  return (
    <>
      <style>{`
        @keyframes dropdownIn {
          from { opacity: 0; transform: translateY(-6px) scale(.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      <div
        ref={ref}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '.4rem',
          background: 'var(--bg-surface)',
          border: `1.5px solid ${open ? 'var(--indigo-400)' : 'var(--border)'}`,
          borderRadius: 8,
          padding: '.3rem .7rem',
          fontSize: '.8rem',
          fontFamily: 'var(--font)',
          fontWeight: 500,
          color: 'var(--text2)',
          transition: 'border-color .15s',
          userSelect: 'none',
        }}
      >
        <span style={{
          color: 'var(--muted)',
          fontSize: '.73rem',
          fontFamily: 'var(--font)',
          marginInlineEnd: '.1rem',
          whiteSpace: 'nowrap',
        }}>
          {label}
        </span>

        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          style={{
            background: 'none',
            border: 'none',
            outline: 'none',
            fontFamily: 'var(--font)',
            fontSize: '.82rem',
            color: 'var(--text)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '.35rem',
            whiteSpace: 'nowrap',
          }}
        >
          {current?.label ?? String(value)}
          <span style={{
            fontSize: '.6rem',
            color: 'var(--indigo-400)',
            transition: 'transform .2s',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            display: 'inline-block',
          }}>
            <FontAwesomeIcon icon={faChevronDown} />
          </span>
        </button>
      </div>

      {open && (
        <DropdownPortal anchorRef={ref} isRtl={isRtl} onClose={() => setOpen(false)}>
          {options.map(opt => {
            const selected = String(opt.value) === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                // Stop the mousedown from bubbling to document so the portal's
                // outside-click handler does NOT fire before our onClick runs.
                onMouseDown={e => e.stopPropagation()}
                onClick={() => { onChange(String(opt.value)); setOpen(false); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  padding: '.5rem .85rem',
                  fontFamily: 'var(--font)',
                  fontSize: '.82rem',
                  fontWeight: selected ? 700 : 500,
                  color: selected ? 'white' : 'var(--text)',
                  background: selected
                    ? 'linear-gradient(135deg, var(--primary-hover), var(--violet-600))'
                    : 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: isRtl ? 'right' : 'left',
                  transition: 'background .1s, color .1s',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => {
                  if (!selected)
                    (e.currentTarget as HTMLButtonElement).style.background = 'var(--indigo-50)';
                }}
                onMouseLeave={e => {
                  if (!selected)
                    (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                }}
              >
                <span style={{ fontFamily: 'var(--font)' }}>{opt.label}</span>
                {selected && (
                  <FontAwesomeIcon
                    icon={faCheck}
                    style={{ fontSize: '.72rem', opacity: .9 }}
                  />
                )}
              </button>
            );
          })}
        </DropdownPortal>
      )}
    </>
  );
}
