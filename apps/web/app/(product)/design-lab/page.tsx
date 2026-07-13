import { notFound } from 'next/navigation';

import { DesignLab } from '@/features/design-lab';

export const metadata = {
  title: 'Design lab',
  robots: { follow: false, index: false },
};

export default function DesignLabPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return (
    <main>
      <DesignLab />
    </main>
  );
}
