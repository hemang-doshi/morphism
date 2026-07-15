export const PRODUCT_NAME = 'Morphism';
export const API_VERSION = 'v1';

export type HealthStatus = {
  status: 'ok' | 'degraded';
  service: 'api' | 'worker';
  database: 'ready' | 'unavailable';
  version: string;
  timestamp: string;
};

export * from './integration.js';
