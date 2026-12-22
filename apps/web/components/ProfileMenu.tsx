'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { saveSettings, useSettings } from '@/lib/settings';

export function ProfileMenu() {
  const { name } = useSettings();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Escape or a click outside closes the menu
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', out);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', out); };
  }, [open]);
  return (
    <div className="profile" ref={box}>
      <button className="avatar" aria-label="Profile and settings" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {name ? name.trim()[0]?.toUpperCase() : 'H'}
      </button>
      {open && (
        <div className="profile-pop">
          <span className="label" style={{ marginTop: 0 }}>Your name</span>
          <input className="input" aria-label="Your name" value={name} placeholder="Shown as the author" onChange={(e) => saveSettings({ name: e.target.value })} />
          <p className="small muted" style={{ margin: '10px 0 12px', lineHeight: 1.5 }}>
            Journals and photos are saved on this device only. Use <i>Back up all</i> in your library now and then, and <i>Import</i> to restore.
          </p>
          <Link className="btn small" href="/templates" onClick={() => setOpen(false)}>Book designs</Link>
        </div>
      )}
    </div>
  );
}
