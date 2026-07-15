'use client';

import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import {
  schemaApi,
  type ContractField,
  type SavedSchema,
  type SchemaMode,
} from '../api/contracts';
import styles from './contract-import.module.css';

const placeholders: Record<Exclude<SchemaMode, 'visual'>, string> = {
  json_schema: JSON.stringify(
    { type: 'object', properties: { sku: { type: 'string' } }, required: ['sku'] },
    null,
    2,
  ),
  sample: JSON.stringify(
    { product: { sku: 'SKU-001', title: 'Example product' }, active: true },
    null,
    2,
  ),
};

export type SchemaEditorClient = Pick<typeof schemaApi, 'normalize' | 'save'>;

export function SchemaEditor({
  integrationId,
  client = schemaApi,
  onSaved,
  initialMode = 'sample',
}: {
  integrationId: string;
  client?: SchemaEditorClient;
  onSaved?: (result: SavedSchema | null) => void;
  initialMode?: SchemaMode;
}) {
  const [mode, setMode] = useState<SchemaMode>(initialMode);
  const [raw, setRaw] = useState('');
  const [fields, setFields] = useState<ContractField[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<SavedSchema | null>(null);

  function invalidateSaved() {
    if (!saved) return;
    setSaved(null);
    onSaved?.(null);
  }

  function currentValue(): unknown {
    if (mode === 'visual') {
      if (fields.length === 0) throw new Error('Add at least one destination field.');
      return fields;
    }
    if (!raw.trim()) throw new Error('Enter the destination contract you want Morphism to use.');
    return JSON.parse(raw) as unknown;
  }

  async function switchMode(next: SchemaMode) {
    if (next === mode) return;
    invalidateSaved();
    setBusy(true);
    setError('');
    try {
      if ((mode === 'visual' && fields.length === 0) || (mode !== 'visual' && !raw.trim())) {
        setFields([]);
        setRaw('');
        setMode(next);
        return;
      }
      const normalized = await client.normalize(mode, currentValue());
      setFields(normalized.fields);
      setRaw(JSON.stringify(normalized.schema, null, 2));
      setMode(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'This contract could not be synchronized.');
    } finally {
      setBusy(false);
    }
  }

  async function save(form: HTMLFormElement) {
    setBusy(true);
    setError('');
    try {
      const result = await client.save(integrationId, {
        name: String(new FormData(form).get('name') ?? ''),
        mode,
        value: currentValue(),
      });
      setSaved(result);
      onSaved?.(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The destination contract is invalid.');
    } finally {
      setBusy(false);
    }
  }

  function updateField(index: number, patch: Partial<ContractField>) {
    invalidateSaved();
    setFields((current) => current.map((field, position) => position === index ? { ...field, ...patch } : field));
  }

  return (
    <form className={styles.schemaEditor} onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget); }}>
      <label className={styles.field}>Contract name<input name="name" required placeholder="Marketplace Product" onChange={invalidateSaved} /></label>
      <div className={styles.tabs} role="tablist" aria-label="Destination contract editor">
        {([['json_schema', 'JSON Schema'], ['sample', 'Representative JSON'], ['visual', 'Visual builder']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} disabled={busy} onClick={() => void switchMode(id)}>{label}</button>
        ))}
      </div>
      {mode === 'visual' ? (
        <div className={styles.fields}>
          {fields.map((field, index) => (
            <div className={styles.fieldRow} key={`${field.path}-${index}`}>
              <input aria-label="Field path" value={field.path} onChange={(event) => updateField(index, { path: event.target.value })} />
              <select aria-label="Field type" value={field.type} onChange={(event) => updateField(index, { type: event.target.value })}>
                {['string', 'integer', 'decimal', 'boolean', 'date', 'timestamp', 'enum'].map((type) => <option key={type}>{type}</option>)}
              </select>
              <label><input type="checkbox" checked={field.required} onChange={(event) => updateField(index, { required: event.target.checked })} /> Required</label>
              <button type="button" aria-label={`Remove ${field.path || 'field'}`} onClick={() => { invalidateSaved(); setFields((current) => current.filter((_, position) => position !== index)); }}><Trash2 aria-hidden="true" size={14} /></button>
            </div>
          ))}
          <button className={styles.addField} type="button" onClick={() => { invalidateSaved(); setFields((current) => [...current, { path: '', type: 'string', required: false, nullable: true }]); }}><Plus aria-hidden="true" size={14} /> Add field</button>
        </div>
      ) : (
        <label className={styles.codeField}>{mode === 'json_schema' ? 'JSON Schema' : 'Representative destination object'}<textarea value={raw} placeholder={placeholders[mode]} spellCheck={false} onChange={(event) => { invalidateSaved(); setRaw(event.target.value); }} /></label>
      )}
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {saved ? <p className={styles.saved} role="status"><CheckCircle2 aria-hidden="true" size={15} /> Destination contract saved · {saved.fieldCount} fields</p> : null}
      <button className={styles.saveButton} disabled={busy || (mode === 'visual' ? fields.length === 0 : !raw.trim())}>{busy ? 'Validating destination…' : 'Validate and save destination'}</button>
    </form>
  );
}
