import { Suspense } from 'react';
import BookScreen from '@/components/screens/BookScreen';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading book…</div>}>
      <BookScreen />
    </Suspense>
  );
}
