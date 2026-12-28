'use client';
import { useEffect } from 'react';
import { initCloud } from '@/lib/cloud';

/** Starts account sync once (if Hikaya is connected to Firebase). */
export function CloudSync() {
  useEffect(() => initCloud(), []);
  return null;
}
