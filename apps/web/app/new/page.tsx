import { Suspense } from 'react';
import NewJourney from '@/components/screens/NewJourney';

export default function Page() {
  return (
    <Suspense fallback={<div className="wizard muted">Loading…</div>}>
      <NewJourney />
    </Suspense>
  );
}
