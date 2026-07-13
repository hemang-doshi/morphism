import { Braces } from 'lucide-react';

import { CompilerHero } from '@/features/marketing/components/compiler-hero';
import { ProductArc } from '@/features/marketing/components/product-arc';
import { ProductPreview } from '@/features/marketing/components/product-preview';
import { TrustRow } from '@/features/marketing/components/trust-row';
import styles from '@/features/marketing/marketing.module.css';

export default function Home() {
  return (
    <main className={styles.landing}>
      <nav className={styles.topbar} aria-label="Landing navigation">
        <a className={styles.brand} href="#top" aria-label="Morphism home">
          <span className={styles.brandMark} aria-hidden="true"><Braces size={16} /></span>
          Morphism
        </a>
        <div className={styles.navActions}>
          <span className={styles.localPill}><i /> Runs in your workspace</span>
          <a href="/integrations">Open Morphism</a>
        </div>
      </nav>
      <div id="top"><CompilerHero /></div>
      <TrustRow />
      <ProductArc />
      <ProductPreview />
    </main>
  );
}
