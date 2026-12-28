import { Suspense } from 'react';
import MapScreen from '@/components/screens/MapScreen';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading the map…</div>}>
      <MapScreen />
    </Suspense>
  );
}
