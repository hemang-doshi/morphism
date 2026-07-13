import { Suspense } from 'react';

import { DestinationContractRoute } from '@/features/contracts/components/contract-acquisition-route';

export default function DestinationContractPage() {
  return <Suspense fallback={null}><DestinationContractRoute /></Suspense>;
}
