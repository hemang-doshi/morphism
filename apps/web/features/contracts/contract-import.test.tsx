import '@testing-library/jest-dom/vitest';

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ContractMethodPicker } from './components/contract-method-picker';
import { FileContractImport, type FileContractClient } from './components/file-contract-import';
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

  it('keeps JSON Schema, representative JSON, and visual modes synchronized through the server normalizer', async () => {
    const user = userEvent.setup();
    const normalize = vi.fn().mockResolvedValue({
      schema: { type: 'object', properties: { sku: { type: 'string' } } },
      fields: [{ path: 'sku', type: 'string', required: true, nullable: false }],
    });
    const save = vi.fn().mockResolvedValue({ targetSchemaId: 'target_1', fieldCount: 1, version: 1 });
    const client: SchemaEditorClient = { normalize, save };
    render(<SchemaEditor integrationId="integration_1" client={client} />);

    await user.click(screen.getByRole('tab', { name: 'Visual builder' }));
    expect(normalize).toHaveBeenCalledWith('sample', expect.any(Object));
    expect(screen.getByLabelText('Field path')).toHaveValue('sku');
    await user.click(screen.getByRole('button', { name: 'Validate and save destination' }));
    expect(save).toHaveBeenCalledWith(
      'integration_1',
      expect.objectContaining({ mode: 'visual', name: 'Destination contract' }),
    );
    expect(await screen.findByText(/Destination contract saved/i)).toBeInTheDocument();
  });
});
