'use client';

import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import { api } from '../../lib/api';
import { Button } from '@/components/ui/button';
import { SettingsSectionNav } from '@/features/settings/settings-section-nav';
import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';

import styles from '../settings-pages.module.css';

type Member = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  rawDataAccess: boolean;
};

type Data = {
  workspace: {
    name: string;
    mode: 'personal' | 'team';
    policy: { approval: 'self' | 'one_reviewer' | 'four_eyes' };
  };
  members: Member[];
};

export default function TeamSettings() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const load = () =>
    api<Data>('/api/v1/workspace').then((result) => {
      setData(result);
      setLoadState('ready');
    });

  useEffect(() => {
    void load().catch((reason) => {
      setLoadState('error');
      setError(reason instanceof Error ? reason.message : 'Workspace settings unavailable.');
    });
  }, []);

  async function retryLoad() {
    setLoadState('loading');
    setError('');
    try {
      await load();
    } catch (reason) {
      setLoadState('error');
      setError(reason instanceof Error ? reason.message : 'Workspace settings unavailable.');
    }
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setError('');
    setNotice('');
    try {
      await api('/api/v1/workspace/members', {
        method: 'POST',
        body: JSON.stringify({
          email: form.get('email'),
          displayName: form.get('displayName'),
          password: form.get('password'),
          role: form.get('role'),
          rawDataAccess: form.get('rawDataAccess') === 'on',
        }),
      });
      setNotice('Member saved. Passwords are stored as salted scrypt hashes.');
      formElement.reset();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Member could not be saved.');
    }
  }

  async function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const mode = form.get('mode');
    setError('');
    setNotice('');
    try {
      await api('/api/v1/workspace', {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.get('name'),
          mode,
          approval: mode === 'personal' ? 'self' : form.get('approval'),
        }),
      });
      setNotice(
        mode === 'team'
          ? 'Team mode enabled. Sign in again with the owner account.'
          : 'Personal mode enabled.',
      );
      if (mode === 'team') window.location.assign('/login');
      else await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Policy could not be saved.');
    }
  }

  return (
    <ProductProviders>
      <ProductShell>
        <section className={styles.page}>
          <SettingsSectionNav current="workspace" />
          <header className={styles.header}>
            <div className={styles.headerCopy}>
              <p className={styles.eyebrow}>Local identity and policy</p>
              <h1>Workspace and approvals</h1>
              <p>
                The local API enforces every role, approval policy, and raw-data permission.
              </p>
            </div>
            <div className={styles.headerActions}>
              <Button asChild variant="outline">
                <a href="/login">Open sign in</a>
              </Button>
            </div>
          </header>

          {loadState === 'loading' ? (
            <section aria-busy="true" className={styles.loadingState}>
              <p role="status">Loading workspace settings…</p>
            </section>
          ) : null}

          {error ? (
            <div className={styles.alert} role="alert">
              <span>{error}</span>
              {loadState === 'error' ? (
                <Button onClick={() => void retryLoad()} size="sm" type="button" variant="outline">
                  Retry loading workspace settings
                </Button>
              ) : (
                <Button
                  aria-label="Dismiss error"
                  className={styles.alertDismiss}
                  onClick={() => setError('')}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          ) : null}
          {notice ? (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          ) : null}

          {loadState === 'ready' && data ? (
            <div className={styles.policyGrid}>
              <form className={styles.card} onSubmit={(event) => void savePolicy(event)}>
                <div className={styles.cardTitle}>
                  <p className={styles.eyebrow}>Operating mode</p>
                  <h2>Workspace policy</h2>
                </div>
                <label className={styles.field}>
                  Workspace name
                  <input className={styles.control} defaultValue={data.workspace.name} name="name" required />
                </label>
                <label className={styles.field}>
                  Mode
                  <select className={styles.control} defaultValue={data.workspace.mode} name="mode">
                    <option value="personal">Personal · implicit owner</option>
                    <option value="team">Team · session login</option>
                  </select>
                </label>
                <label className={styles.field}>
                  Team approval
                  <select
                    className={styles.control}
                    defaultValue={data.workspace.policy.approval}
                    name="approval"
                  >
                    <option value="one_reviewer">One reviewer</option>
                    <option value="four_eyes">Four eyes</option>
                  </select>
                </label>
                <p className={styles.fieldHelp}>
                  Before enabling team mode, save an owner account below. Team mode immediately
                  requires a secure session cookie.
                </p>
                <Button type="submit">Save policy</Button>
              </form>

              <form className={styles.card} onSubmit={(event) => void addMember(event)}>
                <div className={styles.cardTitle}>
                  <p className={styles.eyebrow}>Local account</p>
                  <h2>Add or update member</h2>
                </div>
                <label className={styles.field}>
                  Email
                  <input className={styles.control} name="email" required type="email" />
                </label>
                <label className={styles.field}>
                  Display name
                  <input className={styles.control} name="displayName" required />
                </label>
                <label className={styles.field}>
                  Password
                  <input
                    autoComplete="new-password"
                    className={styles.control}
                    minLength={12}
                    name="password"
                    required
                    type="password"
                  />
                </label>
                <label className={styles.field}>
                  Role
                  <select className={styles.control} name="role">
                    {['owner', 'admin', 'mapper', 'reviewer', 'operator', 'viewer'].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.checkRow}>
                  <input name="rawDataAccess" type="checkbox" />
                  <span>Allow raw-data access</span>
                </label>
                <Button type="submit">Save member</Button>
              </form>

              <section className={styles.card}>
                <div className={styles.cardTitle}>
                  <p className={styles.eyebrow}>Membership</p>
                  <h2>{data.members.length} members</h2>
                </div>
                {data.members.length ? (
                  <div className={styles.memberList}>
                    {data.members.map((item) => (
                      <article className={styles.member} key={item.id}>
                        <span aria-hidden="true" className={styles.memberAvatar}>
                          {item.displayName.slice(0, 1)}
                        </span>
                        <div>
                          <strong>{item.displayName}</strong>
                          <p>{item.email}</p>
                          <small>
                            {item.role} · raw data {item.rawDataAccess ? 'allowed' : 'restricted'}
                          </small>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className={styles.empty}>
                    <p>No local member accounts are configured yet.</p>
                  </div>
                )}
              </section>
            </div>
          ) : null}
        </section>
      </ProductShell>
    </ProductProviders>
  );
}
