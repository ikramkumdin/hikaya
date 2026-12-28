'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { announce, exportBackup, importFile, listJournals, type ImportChoice, type ImportClash } from '@/lib/db';
import { backupFileName, lastBackup, markBackedUp, needsBackup, saveFile } from '@/lib/backup';
import { useTemplates } from '@/lib/hooks';
import { ImportDialog } from '@/components/ImportDialog';
import Link from 'next/link';
import { saveSettings, useSettings } from '@/lib/settings';
import { signIn, signOut, useCloud } from '@/lib/cloud';

export function ProfileMenu() {
  const { name } = useSettings();
  const cloud = useCloud();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const templates = useTemplates();
  const file = useRef<HTMLInputElement>(null);
  const [backing, setBacking] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const [due, setDue] = useState(false);
  const [ask, setAsk] = useState<{ clashes: ImportClash[]; resolve: (c: ImportChoice) => void } | null>(null);
  useEffect(() => {
    listJournals().then((js) => { setLast(lastBackup()); setDue(needsBackup(js)); }).catch(() => undefined);
  }, [open]);

  async function backup() {
    setBacking(true);
    try {
      const { blob } = await exportBackup(templates.custom);
      await saveFile(blob, backupFileName());
      markBackedUp();
      setLast(lastBackup());
      setDue(false);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') alert(`The backup could not be saved: ${(e as Error).message}`);
    } finally {
      setBacking(false);
    }
  }
  async function restore(f?: File) {
    if (!f) return;
    try {
      const added = await importFile(f, (clashes) => new Promise<ImportChoice>((resolve) => setAsk({ clashes, resolve })));
      setAsk(null);
      if (!added.length) return;
      setOpen(false);
      announce();
      if (added.length === 1) router.push(`/journal?id=${added[0].id}`);
      else alert(`Restored ${added.length} journals.`);
    } catch (e) {
      setAsk(null);
      alert((e as Error).message);
    }
  }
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
        {cloud.user ? <i className={`sync-dot ${cloud.error ? 'err' : cloud.syncing ? 'busy' : ''}`} aria-hidden="true" /> : due && <i className="sync-dot due" aria-hidden="true" />}
      </button>
      {open && (
        <div className="profile-pop">
          <span className="label" style={{ marginTop: 0 }}>Your name</span>
          <input className="input" aria-label="Your name" value={name} placeholder="Shown as the author" onChange={(e) => saveSettings({ name: e.target.value })} />
          <div className={`account ${due && !cloud.user ? 'due' : ''}`}>
            <span className="label">Account</span>
            {cloud.user ? (
              <>
                <p className="small" style={{ margin: '0 0 6px', lineHeight: 1.5 }}>
                  Signed in as <b>{cloud.user.email}</b>.<br />
                  {cloud.error ? <span style={{ color: 'var(--danger)' }}>Sync problem: {cloud.error}</span> : cloud.syncing ? 'Syncing…' : '✓ Trips, journals and photos are saved in your account.'}
                </p>
                <button className="btn small ghost" onClick={() => signOut()}>Sign out</button>
              </>
            ) : cloud.available ? (
              <>
                <p className="small muted" style={{ margin: '0 0 8px', lineHeight: 1.5 }}>
                  Sign in to keep your journals and photos in your account (the same one as MIZAN and Lifolio) and open them on any device.
                </p>
                <button className="btn small primary" onClick={() => signIn()}>Sign in with Google</button>
              </>
            ) : (
              <p className="small muted" style={{ margin: 0, lineHeight: 1.5 }}>
                {cloud.ready ? 'Trips, journals and photos are saved on this device only.' : 'Connecting to your account…'}
                {cloud.ready && cloud.why && <><br /><span className="tiny">Sign-in isn&apos;t available: {cloud.why}.</span></>}
              </p>
            )}
            <div className="account-backup">
              <b className="small">Backup file</b>
              <p className="small muted" style={{ margin: '2px 0 8px', lineHeight: 1.5 }}>
                {due && !cloud.user ? <b style={{ color: '#8E3F18' }}>Time for a backup. </b> : null}
                {last ? `Last one: ${new Date(last).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}. ` : 'None yet. '}
                {cloud.user ? 'An extra copy of every trip and photo, to keep in Google Drive.' : 'One file holds every trip and photo. Keep it in Google Drive.'}
              </p>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn small accent" onClick={backup} disabled={backing}>{backing ? 'Preparing…' : 'Back up all'}</button>
                <button className="btn small ghost" onClick={() => file.current?.click()}>Restore / import</button>
              </div>
              <input ref={file} type="file" accept=".json,.journal,application/json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          </div>
          <Link className="btn small" href="/templates" onClick={() => setOpen(false)}>Book designs</Link>
        </div>
      )}
      {ask && <ImportDialog clashes={ask.clashes} onChoose={ask.resolve} />}
    </div>
  );
}
