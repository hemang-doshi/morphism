'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { api } from '../lib/api';
import { Button } from '@/components/ui/button';
import { PreferencesControls } from '@/features/preferences/preferences-controls';
import { MorphismMark } from '@/features/shell/morphism-mark';
import { ProductProviders } from '@/features/shell/product-providers';

import styles from './login.module.css';
import { safeNextPath } from './next';

export default function LoginPage() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      const requestedNext = safeNextPath(new URLSearchParams(window.location.search).get('next'));
      if (requestedNext) {
        router.replace(requestedNext);
      } else {
        const onboarding = await api<{ nextRoute: string }>('/api/v1/onboarding/status');
        router.replace(safeNextPath(onboarding.nextRoute) ?? '/integrations');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProductProviders>
      <main className={styles.shell}>
        <header className={styles.header}>
          <a aria-label="Morphism home" className={styles.brand} href="/">
            <MorphismMark />
            <span>Morphism</span>
          </a>
          <PreferencesControls collapsed />
        </header>
        <form className={styles.card} onSubmit={(event) => void login(event)}>
          <p className={styles.eyebrow}>Team workspace</p>
          <h1>Sign in locally</h1>
          <p className={styles.description}>
            Your password and session stay on this machine. Personal mode does not require sign in.
          </p>
          {error ? (
            <p className={styles.alert} role="alert">
              {error}
            </p>
          ) : null}
          <label className={styles.field}>
            Email
            <input
              autoComplete="username"
              className={styles.control}
              name="email"
              required
              type="email"
            />
          </label>
          <label className={styles.field}>
            Password
            <input
              autoComplete="current-password"
              className={styles.control}
              minLength={12}
              name="password"
              required
              type="password"
            />
          </label>
          <Button disabled={busy} type="submit">
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
          <a className={styles.returnLink} href="/settings/workspace">
            Return to workspace settings
          </a>
        </form>
      </main>
    </ProductProviders>
  );
}
