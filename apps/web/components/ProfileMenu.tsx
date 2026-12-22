'use client';
import { useState } from 'react';
import Link from 'next/link';
import { saveSettings, useSettings } from '@/lib/settings';

export function ProfileMenu() {
  const { name } = useSettings();
  const [open, setOpen] = useState(false);
  return (
    <div className="profile">
      <button className="avatar" aria-label="Profile and settings" onClick={() => setOpen((o) => !o)}>
        {name ? name.trim()[0]?.toUpperCase() : 'H'}
      </button>
      {open && (
        <div className="profile-pop">
          <span className="label" style={{ marginTop: 0 }}>Your name</span>
          <input className="input" value={name} placeholder="Shown as the author" onChange={(e) => saveSettings({ name: e.target.value })} />
          <p className="small muted" style={{ margin: '10px 0 12px', lineHeight: 1.5 }}>
            Journals and photos are saved on this device only. Use <i>Back up all</i> in your library now and then, and <i>Import</i> to restore.
          </p>
          <Link className="btn small" href="/templates" onClick={() => setOpen(false)}>Book designs</Link>
        </div>
      )}
    </div>
  );
}
