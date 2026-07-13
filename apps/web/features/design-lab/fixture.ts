export const DESIGN_LAB_SURFACES = [
  'landing-hero',
  'provider-onboarding',
  'integration-library',
  'intent-composer',
  'contract-import',
  'build-progress',
  'decision-review',
  'canvas',
  'test-readiness',
  'version-impact',
  'delivery',
] as const;

export type DesignLabSurface = (typeof DESIGN_LAB_SURFACES)[number];

export type DesignLabFixture = {
  readonly fixtureVersion: 'morphism-design-lab-v1';
  readonly synthetic: true;
  readonly hero: {
    readonly eyebrow: string;
    readonly title: string;
    readonly conclusion: string;
  };
  readonly provider: {
    readonly label: string;
    readonly credential: string;
    readonly state: string;
  };
  readonly integration: {
    readonly name: string;
    readonly status: string;
    readonly nextAction: string;
  };
  readonly intent: string;
  readonly contracts: {
    readonly source: string;
    readonly sourceMethod: string;
    readonly destination: string;
    readonly destinationMethod: string;
  };
  readonly build: {
    readonly state: string;
    readonly conclusion: string;
  };
  readonly decision: {
    readonly mapping: string;
    readonly consequence: string;
  };
  readonly tests: {
    readonly state: string;
    readonly consequence: string;
  };
  readonly version: {
    readonly label: string;
    readonly impact: string;
  };
  readonly delivery: {
    readonly packageState: string;
    readonly githubSupported: false;
    readonly githubMessage: string;
  };
};

export const designLabFixture = {
  fixtureVersion: 'morphism-design-lab-v1',
  synthetic: true,
  hero: {
    eyebrow: 'Open-source Integration compiler',
    title: 'Turn arbitrary partner data into production-ready TypeScript Integrations.',
    conclusion: 'Describe the outcome. Morphism builds the first draft and asks only about consequences.',
  },
  provider: {
    label: 'OpenAI · session credential',
    credential: 'Write-only BYOK key',
    state: 'Representative verified state · not runtime evidence',
  },
  integration: {
    name: 'Supplier catalogue → Marketplace Product',
    status: 'Needs review · 1 consequential decision',
    nextAction: 'Review currency rule',
  },
  intent: 'When a supplier uploads its catalogue, create marketplace products with prices in minor units.',
  contracts: {
    source: 'supplier_catalogue.xlsx',
    sourceMethod: 'Existing XLSX profiling pipeline',
    destination: 'Marketplace Product',
    destinationMethod: 'JSON Schema',
  },
  build: {
    state: 'Building first draft · stage 3 of 4',
    conclusion: '26 routine mappings summarized; checking assumptions',
  },
  decision: {
    mapping: 'price → pricing.listPriceMinor',
    consequence: 'Currency and minor-unit conversion are required before safe tests can complete.',
  },
  tests: {
    state: 'Waiting for one blocking decision',
    consequence: 'Deterministic tests will run automatically after resolution.',
  },
  version: {
    label: 'Draft v1.0.0',
    impact: 'One rule affects pricing.listPriceMinor; no approved version is mutated.',
  },
  delivery: {
    packageState: 'TypeScript package becomes downloadable after version approval.',
    githubSupported: false,
    githubMessage: 'GitHub pull request unavailable · no GitHub capability is configured.',
  },
} as const satisfies DesignLabFixture;

export type DesignLabPreviewProps = {
  fixture: DesignLabFixture;
};
