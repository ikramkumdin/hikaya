import { Suspense } from 'react';
import Home from '@/components/screens/Home';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading…</div>}>
      <Home />
    </Suspense>
  );
}
