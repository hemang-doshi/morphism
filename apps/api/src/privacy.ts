type BrowserSource = {
  encryptedPath?: string | null;
  profile: unknown;
  [key: string]: unknown;
};

function safeProcessingError(error: unknown, message: string): unknown {
  if (!error || typeof error !== 'object') return error ? { message } : error;
  const code = (error as Record<string, unknown>).code;
  return {
    ...(typeof code === 'string' ? { code } : {}),
    message,
  };
}

export function sanitizeProfileForBrowser(profile: unknown, rawDataAccess: boolean): unknown {
  if (!profile || typeof profile !== 'object' || rawDataAccess) return profile;
  const value = profile as Record<string, unknown>;
  const fields = Array.isArray(value.fields)
    ? value.fields.map((field) => {
        if (!field || typeof field !== 'object') return field;
        const safe = { ...(field as Record<string, unknown>) };
        delete safe.commonValues;
        delete safe.maskedSamples;
        delete safe.observed_values;
        delete safe.observedValues;
        delete safe.minimum;
        delete safe.maximum;
        delete safe.median;
        return safe;
      })
    : value.fields;
  return { ...value, fields, previewRows: [] };
}

export function presentSourceForBrowser<T extends BrowserSource>(
  source: T,
  rawDataAccess: boolean,
): Omit<T, 'encryptedPath'> {
  const safe = { ...source };
  delete safe.encryptedPath;
  return {
    ...safe,
    profile: sanitizeProfileForBrowser(source.profile, rawDataAccess),
    ...(safe.error
      ? { error: safeProcessingError(safe.error, 'Source processing failed.') }
      : {}),
  } as Omit<T, 'encryptedPath'>;
}

export function sanitizeContractForBrowser<T>(contract: T, rawDataAccess: boolean): T {
  if (!contract || typeof contract !== 'object') return contract;
  const safe = structuredClone(contract) as T;
  const record = safe as Record<string, unknown>;
  const tests = record.tests;
  if (tests && typeof tests === 'object') {
    const fixtures = (tests as Record<string, unknown>).fixtures;
    if (Array.isArray(fixtures)) (tests as Record<string, unknown>).fixtures = [];
  }
  if (rawDataAccess) return safe;
  const source = record.source;
  if (source && typeof source === 'object') {
    const fields = (source as Record<string, unknown>).fields;
    if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
      (source as Record<string, unknown>).fields = Object.fromEntries(
        Object.entries(fields as Record<string, unknown>).map(([name, field]) => {
          if (!field || typeof field !== 'object' || Array.isArray(field)) return [name, field];
          const safeField = { ...(field as Record<string, unknown>) };
          delete safeField.observed_values;
          delete safeField.observedValues;
          return [name, safeField];
        }),
      );
    }
  }
  const quality = record.quality;
  if (quality && typeof quality === 'object') {
    const fixtures = (quality as Record<string, unknown>).fixtures;
    if (Array.isArray(fixtures)) (quality as Record<string, unknown>).fixtures = [];
  }
  const drift = record.drift;
  if (!drift || typeof drift !== 'object') return safe;
  const findings = (drift as Record<string, unknown>).findings;
  if (!Array.isArray(findings)) return safe;
  (drift as Record<string, unknown>).findings = findings.map((finding) => {
    if (!finding || typeof finding !== 'object') return finding;
    const value = { ...(finding as Record<string, unknown>) };
    if (value.kind === 'enum_added' || value.kind === 'null_rate_shift') {
      delete value.before;
      delete value.after;
      value.summary =
        value.kind === 'null_rate_shift'
          ? 'The null-rate distribution changed.'
          : 'The observed value set changed.';
    }
    return value;
  });
  return safe;
}

export function sanitizeTestResultsForBrowser<T extends Array<Record<string, unknown>>>(
  tests: T,
  rawDataAccess: boolean,
): T {
  if (rawDataAccess) return tests;
  return tests.map((test) => {
    const safe = { ...test };
    delete safe.expected;
    delete safe.actual;
    return safe;
  }) as T;
}

const allowedRestrictedContextKeys = new Set([
  'field',
  'fields',
  'mappingruleid',
  'sourcefield',
  'sourcefields',
  'targetfield',
  'targetfields',
]);

function sanitizeRestrictedContext(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key, child]) => {
        if (!allowedRestrictedContextKeys.has(key.toLowerCase())) return false;
        return (
          ['string', 'number', 'boolean'].includes(typeof child) ||
          (Array.isArray(child) &&
            child.every((item) => ['string', 'number', 'boolean'].includes(typeof item)))
        );
      }),
  );
}

export function sanitizeClarificationForBrowser<T extends { context: unknown }>(
  clarification: T,
  rawDataAccess: boolean,
): T {
  if (rawDataAccess) return clarification;
  const safe = { ...clarification } as Record<string, unknown>;
  if (safe.sensitivity === 'restricted') {
    if (typeof safe.question === 'string')
      safe.question = 'A restricted clarification requires an authorized reviewer.';
    if (typeof safe.reason === 'string')
      safe.reason = 'Restricted business context is hidden by the workspace privacy policy.';
    safe.context = {};
  } else {
    safe.context = sanitizeRestrictedContext(clarification.context);
  }
  delete safe.answer;
  if (safe.responseSchema && typeof safe.responseSchema === 'object') {
    const responseSchema = { ...(safe.responseSchema as Record<string, unknown>) };
    delete responseSchema.default;
    delete responseSchema.enum;
    delete responseSchema.examples;
    safe.responseSchema = responseSchema;
  }
  return safe as T;
}

export function sanitizeJsonSchemaForBrowser<T>(schema: T, rawDataAccess: boolean): T {
  if (rawDataAccess || !schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema))
    return schema.map((item) => sanitizeJsonSchemaForBrowser(item, false)) as T;
  return Object.fromEntries(
    Object.entries(schema as Record<string, unknown>)
      .filter(([key]) => key !== 'examples' && key !== 'default')
      .map(([key, value]) => [key, sanitizeJsonSchemaForBrowser(value, false)]),
  ) as T;
}

export function presentTargetForBrowser<T extends { schema_json?: unknown }>(
  target: T,
  rawDataAccess: boolean,
): T {
  if (rawDataAccess || typeof target.schema_json !== 'string') return target;
  return {
    ...target,
    schema_json: JSON.stringify(
      sanitizeJsonSchemaForBrowser(JSON.parse(target.schema_json), false),
    ),
  };
}

type ExecutionWithPaths = {
  outputPath?: string | null;
  reportJsonPath?: string | null;
  reportHtmlPath?: string | null;
  lineagePath?: string | null;
  rejectedPath?: string | null;
  [key: string]: unknown;
};

export function presentExecutionForBrowser<T extends ExecutionWithPaths>(execution: T) {
  const safe = { ...execution };
  delete safe.outputPath;
  delete safe.reportJsonPath;
  delete safe.reportHtmlPath;
  delete safe.lineagePath;
  delete safe.rejectedPath;
  const safeRecord = safe as Record<string, unknown>;
  if (safeRecord.error)
    safeRecord.error = safeProcessingError(
      safeRecord.error,
      'Execution processing failed.',
    );
  return {
    ...safe,
    artifacts: {
      output: Boolean(execution.outputPath),
      report: Boolean(execution.reportJsonPath),
      html: Boolean(execution.reportHtmlPath),
      lineage: Boolean(execution.lineagePath),
      rejected: Boolean(execution.rejectedPath),
    },
  };
}
