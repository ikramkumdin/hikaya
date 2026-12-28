import { Suspense } from 'react';
import Combine from '@/components/screens/Combine';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading…</div>}>
      <Combine />
    </Suspense>
  );
}
