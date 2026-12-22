'use client';
/** Backups and storage safety for a local-first app: everything lives on this device until it is backed up. */

const KEY = 'hikaya:lastBackup';
const REMIND_AFTER_DAYS = 14;

export function lastBackup(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function markBackedUp() {
  try {
    localStorage.setItem(KEY, new Date().toISOString());
  } catch {
    // private mode: nothing to remember
  }
}

/** True when there are journals changed since the last backup, and that backup is missing or older than two weeks. */
export function needsBackup(journals: { updatedAt: string }[]): boolean {
  if (!journals.length) return false;
  const last = lastBackup();
  if (!last) return true;
  const newest = journals.reduce((m, j) => (j.updatedAt > m ? j.updatedAt : m), '');
  const age = (Date.now() - new Date(last).getTime()) / 864e5;
  return newest > last && age >= REMIND_AFTER_DAYS;
}

/** Ask the browser not to clear this app's storage. Safe to call often. */
export async function keepStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** On phones, open the share sheet (Save to Files, AirDrop…). Elsewhere, download the file. */
export async function saveFile(blob: Blob, name: string): Promise<void> {
  const file = new File([blob], name, { type: blob.type || 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function backupFileName(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `hikaya-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}
