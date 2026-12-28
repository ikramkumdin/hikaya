import { Suspense } from 'react';
import Journals from '@/components/screens/Journals';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading…</div>}>
      <Journals />
    </Suspense>
  );
}
