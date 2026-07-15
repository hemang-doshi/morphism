import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';

import { PortabilitySettings } from './portability-settings';

export default function PortabilitySettingsPage() {
  return (
    <ProductProviders>
      <ProductShell>
        <PortabilitySettings />
      </ProductShell>
    </ProductProviders>
  );
}
