import type { ReactNode } from 'react';

import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <ProductProviders>
      <ProductShell>{children}</ProductShell>
    </ProductProviders>
  );
}
