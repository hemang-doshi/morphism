'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { api } from '../../lib/api';
import { ProductProviders } from '@/features/shell/product-providers';
import { ProductShell } from '@/features/shell/product-shell';
import { SettingsSectionNav } from '@/features/settings/settings-section-nav';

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
  const load = () => api<Data>('/api/v1/workspace').then(setData);
  useEffect(() => {
    void load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : 'Team settings unavailable.'),
    );
  }, []);
  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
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
      event.currentTarget.reset();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Member could not be saved.');
    }
  }
  async function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const mode = form.get('mode');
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
      <section className="workspace governance-page">
        <SettingsSectionNav current="workspace" />
        <header className="governance-hero">
          <div>
            <p className="breadcrumbs">
              <a href="/settings">Provider settings</a> / Team
            </p>
            <p className="eyebrow">Local identity & policy</p>
            <h1>Team and roles</h1>
            <p>
              Permissions are enforced by the local API. Raw-data access is an independent
              capability.
            </p>
          </div>
          <a className="button secondary" href="/login">
            Open sign in
          </a>
        </header>
        {error && (
          <div className="inline-error">
            {error}
            <button onClick={() => setError('')}>×</button>
          </div>
        )}
        {notice && <div className="inline-success">{notice}</div>}
        {data && (
          <div className="governance-grid">
            <form
              className="governance-card settings-card"
              onSubmit={(event) => void savePolicy(event)}
            >
              <p className="eyebrow">Operating mode</p>
              <h2>Workspace policy</h2>
              <label>
                Name
                <input name="name" defaultValue={data.workspace.name} required />
              </label>
              <label>
                Mode
                <select name="mode" defaultValue={data.workspace.mode}>
                  <option value="personal">Personal · implicit owner</option>
                  <option value="team">Team · session login</option>
                </select>
              </label>
              <label>
                Team approval
                <select name="approval" defaultValue={data.workspace.policy.approval}>
                  <option value="one_reviewer">One reviewer</option>
                  <option value="four_eyes">Four eyes</option>
                </select>
              </label>
              <p className="field-help">
                Before enabling team mode, save an owner account below. Team mode immediately
                requires a secure session cookie.
              </p>
              <button>Save policy</button>
            </form>
            <form
              className="governance-card settings-card"
              onSubmit={(event) => void addMember(event)}
            >
              <p className="eyebrow">Local account</p>
              <h2>Add or update member</h2>
              <label>
                Email
                <input name="email" type="email" required />
              </label>
              <label>
                Display name
                <input name="displayName" required />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  minLength={12}
                  required
                  autoComplete="new-password"
                />
              </label>
              <label>
                Role
                <select name="role">
                  {['owner', 'admin', 'mapper', 'reviewer', 'operator', 'viewer'].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="check-row">
                <input name="rawDataAccess" type="checkbox" /> Allow raw-data access
              </label>
              <button>Save member</button>
            </form>
            <section className="governance-card member-card">
              <header>
                <div>
                  <p className="eyebrow">Membership</p>
                  <h2>{data.members.length} members</h2>
                </div>
              </header>
              <div className="evidence-list">
                {data.members.map((item) => (
                  <article key={item.id}>
                    <span className="member-avatar">{item.displayName.slice(0, 1)}</span>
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
            </section>
          </div>
        )}
      </section>
      </ProductShell>
    </ProductProviders>
  );
}
