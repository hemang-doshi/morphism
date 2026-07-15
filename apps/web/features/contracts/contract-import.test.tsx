import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ContractMethodPicker } from './components/contract-method-picker';
import { FileContractImport, type FileContractClient } from './components/file-contract-import';
import { RepresentativeJsonImport } from './components/representative-json-import';
import {
  nextSourceAcquisition,
} from './components/contract-acquisition-route';
import { SchemaEditor, type SchemaEditorClient } from './components/schema-editor';

describe('contract acquisition', () => {
  it('offers only implemented methods as actions and keeps future inputs honest', () => {
    render(<ContractMethodPicker side="source" selected="file_upload" onSelect={() => undefined} />);

    expect(screen.getByRole('button', { name: /Upload a contract or sample/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Paste representative JSON/i })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /^OpenAPI/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Direct OpenAPI ingestion is not available/i)).toBeInTheDocument();
  });

  it('profiles supported files through the real source pipeline and stops polling at terminal state', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const upload = vi.fn().mockResolvedValue({
      id: 'src_1',
      filename: 'products.csv',
      status: 'pending',
      rowCount: null,
      fieldCount: null,
      failureCount: null,
      sensitiveFieldCount: null,
      selectedSheet: null,
      retentionMode: 'discard',
      error: null,
    });
    const get = vi.fn().mockResolvedValue({
      id: 'src_1',
      filename: 'products.csv',
      status: 'ready',
      rowCount: 120,
      fieldCount: 8,
      failureCount: 0,
      sensitiveFieldCount: 1,
      selectedSheet: null,
      retentionMode: 'discard',
      error: null,
    });
    const client: FileContractClient = { upload, get };
    render(
      <FileContractImport
        integrationId="integration_1"
        client={client}
        retentionAvailable={false}
      />,
    );

    const file = new File(['sku,title\n1,Example'], 'products.csv', { type: 'text/csv' });
    await user.upload(screen.getByLabelText('Source contract file'), file);
    expect(screen.getByText('products.csv')).toBeInTheDocument();
    expect(screen.getByLabelText(/Retain encrypted/i)).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Profile source locally' }));
    await act(async () => vi.advanceTimersByTimeAsync(800));

    expect(upload).toHaveBeenCalledWith(
      'integration_1',
      expect.any(FormData),
      expect.objectContaining({ retain: false }),
    );
    expect(await screen.findByText('120')).toBeInTheDocument();
    expect(screen.getByText('Fields')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(2_000));
    expect(get).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('does not poll while the page is hidden and resumes when it becomes visible', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const pending = {
      id: 'src_hidden',
      filename: 'products.json',
      status: 'pending' as const,
      rowCount: null,
      fieldCount: null,
      failureCount: null,
      sensitiveFieldCount: null,
      selectedSheet: null,
      retentionMode: 'discard',
      error: null,
    };
    const ready = {
      ...pending,
      status: 'ready' as const,
      rowCount: 1,
      fieldCount: 1,
      failureCount: 0,
      sensitiveFieldCount: 0,
    };
    const get = vi.fn().mockResolvedValue(ready);
    render(
      <FileContractImport
        integrationId="integration_1"
        client={{ upload: vi.fn().mockResolvedValue(pending), get }}
        retentionAvailable={false}
      />,
    );
    await user.upload(
      screen.getByLabelText('Source contract file'),
      new File(['{"sku":"1"}'], 'products.json', { type: 'application/json' }),
    );
    await user.click(screen.getByRole('button', { name: 'Profile source locally' }));
    await act(async () => vi.advanceTimersByTimeAsync(1_500));
    expect(get).not.toHaveBeenCalled();

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(get).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Fields')).toBeInTheDocument();
    hidden.mockRestore();
    vi.useRealTimers();
  });

  it('keeps JSON Schema, representative JSON, and visual modes synchronized through the server normalizer', async () => {
    const user = userEvent.setup();
    const normalize = vi.fn().mockResolvedValue({
      schema: { type: 'object', properties: { sku: { type: 'string' } } },
      fields: [{ path: 'sku', type: 'string', required: true, nullable: false }],
    });
    const save = vi.fn().mockResolvedValue({ targetSchemaId: 'target_1', fieldCount: 1, version: 1 });
    const client: SchemaEditorClient = { normalize, save };
    render(<SchemaEditor integrationId="integration_1" client={client} />);

    fireEvent.change(
      screen.getByLabelText('Representative destination object'),
      { target: { value: JSON.stringify({ sku: 'SKU-001' }) } },
    );
    await user.click(screen.getByRole('tab', { name: 'Visual builder' }));
    expect(normalize).toHaveBeenCalledWith('sample', expect.any(Object));
    expect(screen.getByLabelText('Field path')).toHaveValue('sku');
    await user.type(screen.getByLabelText('Contract name'), 'Marketplace Product');
    await user.click(screen.getByRole('button', { name: 'Validate and save destination' }));
    expect(save).toHaveBeenCalledWith(
      'integration_1',
      expect.objectContaining({ mode: 'visual', name: 'Marketplace Product' }),
    );
    expect(await screen.findByText(/Destination contract saved/i)).toBeInTheDocument();
  });

  it('invalidates a saved destination whenever visible contract content changes', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const save = vi.fn().mockResolvedValue({
      targetSchemaId: 'target_1',
      fieldCount: 1,
      version: 1,
    });
    render(
      <SchemaEditor
        integrationId="integration_1"
        client={{ normalize: vi.fn(), save }}
        onSaved={onSaved}
      />,
    );

    await user.type(screen.getByLabelText('Contract name'), 'Marketplace Product');
    fireEvent.change(screen.getByLabelText('Representative destination object'), {
      target: { value: JSON.stringify({ sku: 'SKU-001' }) },
    });
    await user.click(screen.getByRole('button', { name: 'Validate and save destination' }));
    expect(await screen.findByText(/Destination contract saved/i)).toBeInTheDocument();
    expect(onSaved).toHaveBeenLastCalledWith(expect.objectContaining({ targetSchemaId: 'target_1' }));

    await user.type(screen.getByLabelText('Representative destination object'), ' ');

    expect(screen.queryByText(/Destination contract saved/i)).not.toBeInTheDocument();
    expect(onSaved).toHaveBeenLastCalledWith(null);
  });

  it('invalidates the previous destination before an asynchronous mode conversion can finish', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    let resolveNormalization!: (value: {
      schema: Record<string, unknown>;
      fields: Array<{ path: string; type: string; required: boolean; nullable: boolean }>;
    }) => void;
    const normalize = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        resolveNormalization = resolve;
      }),
    );
    render(
      <SchemaEditor
        integrationId="integration_1"
        client={{
          normalize,
          save: vi.fn().mockResolvedValue({ targetSchemaId: 'target_1', fieldCount: 1, version: 1 }),
        }}
        onSaved={onSaved}
      />,
    );
    await user.type(screen.getByLabelText('Contract name'), 'Marketplace Product');
    fireEvent.change(screen.getByLabelText('Representative destination object'), {
      target: { value: JSON.stringify({ sku: 'SKU-001' }) },
    });
    await user.click(screen.getByRole('button', { name: 'Validate and save destination' }));
    expect(await screen.findByText(/Destination contract saved/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Visual builder' }));

    expect(screen.queryByText(/Destination contract saved/i)).not.toBeInTheDocument();
    expect(onSaved).toHaveBeenLastCalledWith(null);
    resolveNormalization({
      schema: { type: 'object' },
      fields: [{ path: 'sku', type: 'string', required: true, nullable: false }],
    });
  });

  it('clears a profiled source artifact whenever the acquisition method changes', () => {
    expect(
      nextSourceAcquisition('representative_json'),
    ).toEqual({ method: 'representative_json', ready: null });
  });

  it('uses examples only as placeholders and cannot persist them without user input', () => {
    const { rerender } = render(<RepresentativeJsonImport integrationId="integration_1" />);
    expect(screen.getByLabelText('Representative source JSON')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Profile representative JSON' })).toBeDisabled();

    rerender(
      <SchemaEditor
        integrationId="integration_1"
        client={{ normalize: vi.fn(), save: vi.fn() }}
      />,
    );
    expect(screen.getByLabelText('Representative destination object')).toHaveValue('');
    expect(screen.getByLabelText('Contract name')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Validate and save destination' })).toBeDisabled();
  });
});
