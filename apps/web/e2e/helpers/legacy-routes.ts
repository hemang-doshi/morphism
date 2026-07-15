export type StaticLegacyRoute = {
  source: string;
  target: string;
};

export const staticLegacyRoutes: readonly StaticLegacyRoute[] = [
  { source: '/dashboard', target: '/integrations' },
  { source: '/projects/prj_sample', target: '/integrations?collection=prj_sample' },
  { source: '/adapters/adp_sample/setup', target: '/integrations/adp_sample/overview' },
  { source: '/adapters/adp_sample/source', target: '/integrations/adp_sample/overview' },
  { source: '/adapters/adp_sample/mapping', target: '/integrations/adp_sample/decisions' },
  { source: '/adapters/adp_sample/quality', target: '/integrations/adp_sample/tests' },
  { source: '/adapters/adp_sample/review', target: '/integrations/adp_sample/versions' },
  { source: '/executions', target: '/activity' },
  { source: '/executions/exe_sample', target: '/activity/executions/exe_sample' },
  { source: '/audit', target: '/activity' },
  { source: '/privacy', target: '/settings/privacy' },
  { source: '/settings/team', target: '/settings/workspace' },
] as const;

export function normalizeLocation(location: string, baseURL: string) {
  const url = new URL(location, baseURL);
  return `${url.pathname}${url.search}${url.hash}`;
}
