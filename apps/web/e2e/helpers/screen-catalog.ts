export type ScreenFixture = 'live-seed' | 'public' | 'seeded-browser';

export type ScreenCatalogEntry = {
  readonly id: string;
  readonly label: string;
  readonly path: string;
  readonly heading: string | RegExp;
  readonly fixture: ScreenFixture;
};

/**
 * Production route inventory used by visual, accessibility, responsive, and
 * client-error gates. Every entry is executable; there are no reserved or
 * pending rows in this catalog.
 */
export const screenCatalog: readonly ScreenCatalogEntry[] = [
  {
    id: 'landing',
    label: 'Landing',
    path: '/',
    heading: /Turn arbitrary partner data into verified, versioned integrations/i,
    fixture: 'public',
  },
  {
    id: 'provider-onboarding',
    label: 'Provider onboarding',
    path: '/onboarding/provider',
    heading: 'Choose your AI provider',
    fixture: 'public',
  },
  {
    id: 'integration-library',
    label: 'Integration library',
    path: '/integrations',
    heading: 'Integrations',
    fixture: 'seeded-browser',
  },
  {
    id: 'intent',
    label: 'Creation intent',
    path: '/integrations/new',
    heading: /What are you trying to connect/i,
    fixture: 'seeded-browser',
  },
  {
    id: 'endpoint-confirmation',
    label: 'Endpoint confirmation',
    path: '/integrations/new/confirm?integrationId=adp_sample',
    heading: /Morphism understood this as/i,
    fixture: 'seeded-browser',
  },
  {
    id: 'source-contract',
    label: 'Source contract import',
    path: '/integrations/new/source?integrationId=adp_sample',
    heading: /How would you like to define the source/i,
    fixture: 'seeded-browser',
  },
  {
    id: 'destination-contract',
    label: 'Destination contract import',
    path: '/integrations/new/destination?integrationId=adp_sample',
    heading: /What should a valid destination look like/i,
    fixture: 'seeded-browser',
  },
  {
    id: 'context',
    label: 'Optional context and rules',
    path: '/integrations/new/context?integrationId=adp_sample',
    heading: 'Add context or rules',
    fixture: 'seeded-browser',
  },
  {
    id: 'build-unavailable',
    label: 'Build provider boundary',
    path: '/integrations/new/build?integrationId=adp_sample',
    heading: 'Build the first draft',
    fixture: 'seeded-browser',
  },
  {
    id: 'overview',
    label: 'Integration overview',
    path: '/integrations/adp_sample/overview',
    heading: /Supplier catalogue/i,
    fixture: 'seeded-browser',
  },
  {
    id: 'decisions',
    label: 'Decisions',
    path: '/integrations/adp_sample/decisions',
    heading: 'Decisions',
    fixture: 'seeded-browser',
  },
  {
    id: 'canvas',
    label: 'Canvas',
    path: '/integrations/adp_sample/canvas',
    heading: /Source.*Destination canvas/i,
    fixture: 'seeded-browser',
  },
  {
    id: 'tests',
    label: 'Tests',
    path: '/integrations/adp_sample/tests',
    heading: 'Tests',
    fixture: 'seeded-browser',
  },
  {
    id: 'rules',
    label: 'Context and rules',
    path: '/integrations/adp_sample/context-rules',
    heading: 'Context & Rules',
    fixture: 'seeded-browser',
  },
  {
    id: 'versions',
    label: 'Versions',
    path: '/integrations/adp_sample/versions',
    heading: 'Versions',
    fixture: 'seeded-browser',
  },
  {
    id: 'export',
    label: 'Export',
    path: '/integrations/adp_sample/export',
    heading: 'Export',
    fixture: 'seeded-browser',
  },
  {
    id: 'connections',
    label: 'Connections',
    path: '/connections',
    heading: 'Connections',
    fixture: 'seeded-browser',
  },
  {
    id: 'activity',
    label: 'Activity',
    path: '/activity',
    heading: 'Activity',
    fixture: 'seeded-browser',
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/settings',
    heading: 'AI provider settings',
    fixture: 'seeded-browser',
  },
] as const;

export const workspaceScreenCatalog = screenCatalog.filter(
  (screen) => screen.fixture === 'seeded-browser' && screen.id !== 'build-unavailable',
);
