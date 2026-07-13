'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

import { api } from '../lib/api';
import { PreferencesControls } from '@/features/preferences/preferences-controls';
import { ProductProviders } from '@/features/shell/product-providers';
import { MorphismMark } from '@/features/shell/morphism-mark';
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
      <main className="login-shell">
      <header>
        <a className="brand" href="/">
          <MorphismMark />
          <span>Morphism</span>
        </a>
        <PreferencesControls collapsed />
      </header>
      <form className="login-card" onSubmit={(event) => void login(event)}>
        <p className="eyebrow">Team workspace</p>
        <h1>Sign in locally</h1>
        <p>
          Your password and session stay on this machine. Personal mode does not require sign in.
        </p>
        {error && <div className="inline-error">{error}</div>}
        <label>
          Email
          <input name="email" type="email" required autoComplete="username" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            minLength={12}
            required
            autoComplete="current-password"
          />
        </label>
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <a href="/settings/team">Return to team settings</a>
      </form>
      </main>
    </ProductProviders>
  );
}
