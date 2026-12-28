import { Suspense } from 'react';
import JournalBuilder from '@/components/screens/JournalBuilder';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading…</div>}>
      <JournalBuilder />
    </Suspense>
  );
}
