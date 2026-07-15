export type ContractSide = 'source' | 'destination';

export type ContractMethodId =
  | 'file_upload'
  | 'representative_json'
  | 'json_schema'
  | 'visual_builder'
  | 'openapi'
  | 'postman'
  | 'documentation'
  | 'database_schema'
  | 'live_api';

export type ContractAcquisitionCapability = {
  id: ContractMethodId;
  side: ContractSide | 'both';
  label: string;
  description: string;
  available: boolean;
  acceptedFormats?: readonly string[];
  recovery?: string;
};

export const contractAcquisitionCapabilities: readonly ContractAcquisitionCapability[] = [
  {
    id: 'file_upload',
    side: 'source',
    label: 'Upload a contract or sample',
    description: 'Profile a local CSV, TSV, Excel, JSON, or NDJSON file.',
    available: true,
    acceptedFormats: ['.csv', '.tsv', '.xlsx', '.json', '.ndjson'],
  },
  {
    id: 'json_schema',
    side: 'destination',
    label: 'Import JSON Schema',
    description: 'Use an existing JSON Schema as the destination contract.',
    available: true,
    acceptedFormats: ['application/schema+json', 'application/json'],
  },
  {
    id: 'representative_json',
    side: 'both',
    label: 'Paste representative JSON',
    description: 'Use a representative payload to infer a contract locally.',
    available: true,
    acceptedFormats: ['application/json'],
  },
  {
    id: 'visual_builder',
    side: 'destination',
    label: 'Build a destination contract',
    description: 'Define destination fields with the existing local schema builder.',
    available: true,
  },
  {
    id: 'openapi',
    side: 'both',
    label: 'OpenAPI',
    description: 'Direct OpenAPI ingestion is not available in this release.',
    available: false,
    recovery: 'Export a representative JSON payload or JSON Schema and import that instead.',
  },
  {
    id: 'postman',
    side: 'both',
    label: 'Postman collection',
    description: 'Direct Postman collection ingestion is not available in this release.',
    available: false,
    recovery: 'Export a representative JSON payload and import it instead.',
  },
  {
    id: 'documentation',
    side: 'both',
    label: 'API documentation',
    description: 'Documentation crawling is not available in this release.',
    available: false,
    recovery: 'Provide a representative payload or JSON Schema.',
  },
  {
    id: 'database_schema',
    side: 'both',
    label: 'Database schema',
    description: 'Database connections are not available in this local release.',
    available: false,
    recovery: 'Export a representative file or JSON Schema.',
  },
  {
    id: 'live_api',
    side: 'both',
    label: 'Live API',
    description: 'Business API connections and live calls are not available.',
    available: false,
    recovery: 'Use a local representative payload; no live request will be made.',
  },
] as const;

export function getAvailableContractMethods(side: ContractSide) {
  return contractAcquisitionCapabilities.filter(
    (item) => item.available && (item.side === side || item.side === 'both'),
  );
}
