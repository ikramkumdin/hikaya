'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { saveSettings, useSettings } from '@/lib/settings';
import { hasFirebase, signIn, signOut, useCloud } from '@/lib/cloud';

export function ProfileMenu() {
  const { name } = useSettings();
  const cloud = useCloud();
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
        {name ? name.trim()[0]?.toUpperCase() : cloud.user?.displayName?.[0]?.toUpperCase() ?? 'H'}
        {cloud.user && <i className={`sync-dot ${cloud.error ? 'err' : cloud.syncing ? 'busy' : ''}`} aria-hidden="true" />}
      </button>
      {open && (
        <div className="profile-pop">
          <span className="label" style={{ marginTop: 0 }}>Your name</span>
          <input className="input" aria-label="Your name" value={name} placeholder="Shown as the author" onChange={(e) => saveSettings({ name: e.target.value })} />
          {hasFirebase ? (
            <div className="account">
              <span className="label">Your account</span>
              {cloud.user ? (
                <>
                  <p className="small" style={{ margin: '0 0 6px', lineHeight: 1.5 }}>
                    Signed in as <b>{cloud.user.email}</b>.<br />
                    {cloud.error ? <span style={{ color: 'var(--danger)' }}>Sync problem: {cloud.error}</span> : cloud.syncing ? 'Syncing…' : '✓ Your journals and photos are saved in your account.'}
                  </p>
                  <button className="btn small ghost" onClick={() => signOut()}>Sign out</button>
                </>
              ) : (
                <>
                  <p className="small muted" style={{ margin: '0 0 8px', lineHeight: 1.5 }}>
                    Sign in to keep your journals and photos in your account (the same one as MIZAN and Lifolio) and open them on any device.
                  </p>
                  <button className="btn small primary" onClick={() => signIn()}>Sign in with Google</button>
                </>
              )}
            </div>
          ) : (
            <p className="small muted" style={{ margin: '10px 0 12px', lineHeight: 1.5 }}>
              Journals and photos are saved on this device only. Use <i>Back up all</i> in your library now and then, and <i>Import</i> to restore.
            </p>
          )}
          <Link className="btn small" href="/templates" onClick={() => setOpen(false)}>Book designs</Link>
        </div>
      )}
    </div>
  );
}
