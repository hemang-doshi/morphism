import { Suspense } from 'react';

import { SourceContractRoute } from '@/features/contracts/components/contract-acquisition-route';

export default function SourceContractPage() {
  return <Suspense fallback={null}><SourceContractRoute /></Suspense>;
}
