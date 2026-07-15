import type { ReactNode } from 'react';

import { ProductProviders } from '@/features/shell/product-providers';

export default function ProductLayout({ children }: { children: ReactNode }) {
  return <ProductProviders>{children}</ProductProviders>;
}
