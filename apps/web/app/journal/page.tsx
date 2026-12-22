import { Suspense } from 'react';
import JournalEditor from '@/components/screens/JournalEditor';

export default function Page() {
  return (
    <Suspense fallback={<div className="wrap muted">Loading journal…</div>}>
      <JournalEditor />
    </Suspense>
  );
}
