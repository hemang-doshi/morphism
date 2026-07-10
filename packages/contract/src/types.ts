export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type Row = Record<string, JsonValue | undefined>;

export type ExpressionOperator =
  | 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'
  | 'and' | 'or' | 'not' | 'add' | 'subtract' | 'multiply' | 'divide';

export type TransformNode =
  | { op: 'field'; name: string }
  | { op: 'literal'; value: JsonValue }
  | { op: 'identity' | 'rename'; input: TransformNode }
  | { op: 'cast'; input: TransformNode; to: 'string' | 'integer' | 'decimal' | 'boolean' }
  | { op: 'trim' | 'uppercase' | 'lowercase' | 'title_case'; input: TransformNode }
  | { op: 'null_normalize'; input: TransformNode; values: JsonPrimitive[] }
  | { op: 'default'; input: TransformNode; value: JsonValue }
  | { op: 'conditional_default'; input: TransformNode; when: TransformNode; value: JsonValue }
  | { op: 'concatenate'; inputs: TransformNode[]; separator: string }
  | { op: 'split'; input: TransformNode; separator: string; index: number }
  | { op: 'substring'; input: TransformNode; start: number; length?: number }
  | { op: 'regex_extract'; input: TransformNode; pattern: string; group: number }
  | { op: 'regex_replace'; input: TransformNode; pattern: string; replacement: string; flags?: string }
  | { op: 'lookup'; input: TransformNode; table: Record<string, JsonPrimitive>; on_missing: 'null' | 'keep' | 'reject' }
  | { op: 'parse_date'; input: TransformNode; formats: string[] }
  | { op: 'format_date'; input: TransformNode; format: string }
  | { op: 'timezone_convert'; input: TransformNode; from: string; to: string }
  | { op: 'parse_decimal'; input: TransformNode; decimal_separator?: '.' | ','; thousands_separator?: ',' | '.' | ' ' }
  | { op: 'parse_currency'; input: TransformNode; currency: string; locale?: string }
  | { op: 'currency_to_minor'; input: TransformNode; currency: string; scale?: number; rounding?: 'half_up' | 'half_even' | 'down' }
  | { op: 'unit_convert'; value: TransformNode; unit: TransformNode; to: string }
  | { op: 'arithmetic'; operator: 'add' | 'subtract' | 'multiply' | 'divide'; left: TransformNode; right: TransformNode }
  | { op: 'boolean_normalize'; input: TransformNode; true_values: JsonPrimitive[]; false_values: JsonPrimitive[] }
  | { op: 'conditional'; condition: TransformNode; then: TransformNode; else: TransformNode }
  | { op: 'coalesce'; inputs: TransformNode[] }
  | { op: 'nested_object'; fields: Record<string, TransformNode> }
  | { op: 'expression'; operator: ExpressionOperator; args: TransformNode[] };

export type ValidationRule =
  | { op: 'required' }
  | { op: 'type'; type: 'string' | 'integer' | 'decimal' | 'boolean' | 'date' | 'object' }
  | { op: 'enum'; values: JsonPrimitive[] }
  | { op: 'pattern'; pattern: string }
  | { op: 'minimum' | 'maximum'; value: string | number }
  | { op: 'length'; minimum?: number; maximum?: number }
  | { op: 'unique' }
  | { op: 'cross_field'; left: string; operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'; right: string }
  | { op: 'row_predicate'; expression: TransformNode }
  | { op: 'allowed_null_rate'; maximum: number }
  | { op: 'date_ordering'; before: string; after: string }
  | { op: 'decimal_precision'; maximum: number }
  | { op: 'prohibited_value'; values: JsonPrimitive[] };

export type Contract = {
  spec: 'morphism.contract.v1';
  metadata: { name: string; version: string; status: 'draft' | 'in_review' | 'published'; description?: string };
  source: { format: 'csv' | 'tsv' | 'xlsx' | 'json' | 'ndjson'; sheet?: string; fingerprint: string; fields: Record<string, { type: string; required?: boolean; semantic_hint?: string; observed_values?: JsonPrimitive[] }> };
  target: { schema_ref?: string; fingerprint: string; required_fields?: string[] };
  mappings: Array<{ id: string; target: string; sources: string[]; transform: TransformNode; assumptions?: Array<{ id: string; text: string; evidence_ref?: string }>; aliases?: string[]; status: 'unresolved' | 'unmapped' | 'suggested' | 'reviewed' | 'approved' | 'rejected' | 'needs_clarification' | 'invalid' | 'intentionally_ignored' | 'deprecated'; locked?: boolean; reversible: boolean | 'full' | 'partial' | 'none'; lossy?: boolean; suggestion?: { mapping_type: 'direct' | 'transformed' | 'composite'; deterministic_score: number; model_score?: number; combined_confidence: number; evidence: string[]; assumptions: string[]; risks: string[]; human_approval_required: boolean } }>;
  validations: Array<{ id: string; target?: string; rule: ValidationRule; severity: 'error' | 'warning'; message?: string }>;
  reconciliation: Array<{ id: string; op: 'row_count' | 'null_count' | 'unique_count' | 'sum' | 'minimum' | 'maximum' | 'identifier_hash'; field?: string; expectation?: string; expected?: string | number; tolerance?: { type: 'absolute' | 'percentage'; value: string | number }; severity: 'error' | 'info' }>;
  tests: { fixtures: Array<{ input: string; expected: string }>; requirements: { deterministic_rerun: boolean; mapping_completeness: boolean; target_schema?: boolean } };
  quality?: {
    failure_policy: 'quarantine' | 'reject' | 'fail_job';
    fixtures: Array<{ id: string; name: string; input: Row[]; expected?: Array<Record<string, JsonValue>>; origin: 'golden' | 'generated' | 'manual'; accepted: boolean; rationale?: string }>;
    reconciliation_exceptions: Array<{ id: string; reconciliation_id: string; reason: string; status: 'requested' | 'approved' | 'rejected'; requested_by: string; requested_at: string; approved_by?: string; approved_at?: string }>;
  };
  approvals: { policy: 'self' | 'one_reviewer' | 'four_eyes'; records: Array<{ actor: string; role: string; decision: 'approved' | 'rejected'; timestamp: string }> };
  compatibility: { recommended_change?: 'patch' | 'minor' | 'major'; confirmed_change?: 'patch' | 'minor' | 'major'; runtime_major?: number };
  provenance: { generated_by: string; application_version: string; ai?: { suggestions_used: boolean; calls: Array<{ provider: string; model: string; prompt_template: string; context_fingerprint: string; response_fingerprint: string }> } };
};
