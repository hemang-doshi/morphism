import { PortabilitySettings } from '@/features/settings/portability-settings';
import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';

export default function PortabilitySettingsPage() {
  return (
    <ProductProviders>
      <ProductShell>
        <PortabilitySettings />
      </ProductShell>
    </ProductProviders>
  );
}
