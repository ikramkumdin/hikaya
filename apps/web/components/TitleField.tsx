'use client';
import { useLayoutEffect, useRef } from 'react';

/** A large title that wraps onto more lines instead of being cut off. Enter finishes editing. */
export function TitleField({ value, onChange, placeholder, label, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string; autoFocus?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      className="title-input"
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={label}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
    />
  );
}
