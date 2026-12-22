import { Suspense } from 'react';
import Templates from '@/components/screens/Templates';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading templates…</div>}>
      <Templates />
    </Suspense>
  );
}
