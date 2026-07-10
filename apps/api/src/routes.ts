import { createHash, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';

import { mappingSchema } from '@morphism/contract';
import { attachTargetSchema, createAdapter, createProject, createSourceArtifact, deleteProject, getAdapter, getProject, getSourceArtifact, listMappingMemory, listProjects, saveMappingDraft, updateProject, updateSourceField, workspaceRoot } from '@morphism/database';
import { suggestMappings, type MatchSourceField, type MappingMemory } from '@morphism/matcher';
import { SOURCE_LIMITS } from '@morphism/parsers';
import { buildTargetFromFields, importJsonSchema, inferTargetFromSample, type TargetField } from '@morphism/schema';
import { masterKeyFromEnvironment, safeFileName } from '@morphism/security';

const objectBody = { type: 'object', additionalProperties: false } as const;
const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });
type TargetMode = 'json_schema' | 'sample' | 'visual';

function normalizeTarget(mode: TargetMode, value: unknown) {
  try {
    return mode === 'json_schema' ? importJsonSchema(value) : mode === 'sample' ? inferTargetFromSample(value) : buildTargetFromFields(value as TargetField[]);
  } catch (error) {
    throw fail(400, error instanceof Error ? error.message : 'Target schema is invalid.');
  }
}

export async function registerRoutes(app: FastifyInstance) {
  app.get('/api/v1/projects', { schema: { querystring: { type: 'object', properties: { archived: { type: 'boolean' } } } } }, async (request) => listProjects((request.query as { archived?: boolean }).archived ?? false));
  app.post('/api/v1/projects', { schema: { body: { ...objectBody, required: ['name'], properties: { name: { type: 'string', minLength: 1, maxLength: 100 }, description: { type: 'string', maxLength: 1000 }, partnerName: { type: 'string', maxLength: 100 } } } } }, async (request, reply) => reply.status(201).send(createProject(request.body as { name: string; description?: string; partnerName?: string })));
  app.get('/api/v1/projects/:projectId', async (request) => { const result = getProject((request.params as { projectId: string }).projectId); if (!result) throw fail(404, 'Project not found.'); return result; });
  app.patch('/api/v1/projects/:projectId', { schema: { body: { ...objectBody, properties: { name: { type: 'string', minLength: 1, maxLength: 100 }, description: { type: 'string', maxLength: 1000 }, partnerName: { type: 'string', maxLength: 100 }, action: { enum: ['archive', 'restore'] } } } } }, async (request) => { const result = updateProject((request.params as { projectId: string }).projectId, request.body as { name?: string; description?: string; partnerName?: string; action?: 'archive' | 'restore' }); if (!result) throw fail(404, 'Project not found.'); return result; });
  app.delete('/api/v1/projects/:projectId', { schema: { body: { ...objectBody, required: ['confirmation'], properties: { confirmation: { const: 'DELETE' } } } } }, async (request, reply) => { if ((request.body as { confirmation: string }).confirmation !== 'DELETE') throw fail(400, 'Type DELETE to confirm project deletion.'); if (!deleteProject((request.params as { projectId: string }).projectId)) throw fail(404, 'Project not found.'); return reply.status(204).send(); });
  app.post('/api/v1/projects/:projectId/adapters', { schema: { body: { ...objectBody, required: ['name'], properties: { name: { type: 'string', minLength: 1, maxLength: 100 }, description: { type: 'string', maxLength: 1000 } } } } }, async (request, reply) => { const adapter = createAdapter((request.params as { projectId: string }).projectId, request.body as { name: string; description?: string }); if (!adapter) throw fail(404, 'Project not found.'); return reply.status(201).send(adapter); });
  app.get('/api/v1/adapters/:adapterId', async (request) => { const result = getAdapter((request.params as { adapterId: string }).adapterId); if (!result) throw fail(404, 'Adapter not found.'); const target = result.target as { schema_json?: string } | null; return { ...result, targetFields: target?.schema_json ? normalizeTarget('json_schema', JSON.parse(target.schema_json)).fields : [] }; });
  app.post('/api/v1/adapters/:adapterId/sources', { schema: { consumes: ['multipart/form-data'], querystring: { type: 'object', properties: { selectedSheet: { type: 'string' }, retain: { type: 'boolean' } } } } }, async (request, reply) => {
    const adapterId = (request.params as { adapterId: string }).adapterId; if (!getAdapter(adapterId)) throw fail(404, 'Adapter not found.'); if (!request.isMultipart()) throw fail(400, 'Expected a multipart file upload.');
    const query = request.query as { selectedSheet?: string; retain?: boolean }; if (query.retain && !masterKeyFromEnvironment()) throw fail(409, 'Retention requires MORPHISM_MASTER_KEY; ephemeral mode is active.');
    const part = await request.file(); if (!part) throw fail(400, 'Choose one source file.'); const bytes = await part.toBuffer();
    const extension = part.filename.toLowerCase().split('.').at(-1) ?? ''; const formatLimit = extension === 'xlsx' ? SOURCE_LIMITS.xlsxBytes : SOURCE_LIMITS.ordinaryBytes; if (bytes.length > formatLimit) throw fail(413, `This format is limited to ${Math.round(formatLimit / 1024 / 1024)} MB.`);
    const filename = safeFileName(part.filename); const tempPath = resolve(workspaceRoot(), '.morphism', 'temp', `upload_${randomUUID()}`); writeFileSync(tempPath, bytes, { flag: 'wx', mode: 0o600 });
    const artifact = createSourceArtifact({ adapterId, filename, format: extension, checksum: `sha256:${createHash('sha256').update(bytes).digest('hex')}`, sizeBytes: bytes.length, ...(query.selectedSheet ? { selectedSheet: query.selectedSheet } : {}), retain: query.retain ?? false, tempPath, mimeType: part.mimetype });
    return reply.status(202).send(artifact);
  });
  app.get('/api/v1/sources/:sourceId', async (request) => { const result = getSourceArtifact((request.params as { sourceId: string }).sourceId); if (!result) throw fail(404, 'Source artifact not found.'); return result; });
  app.patch('/api/v1/sources/:sourceId/fields/:fieldName', { schema: { body: { ...objectBody, properties: { inferredType: { enum: ['null', 'string', 'integer', 'decimal', 'boolean', 'date'] }, sensitiveKinds: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 40 } }, description: { type: 'string', maxLength: 500 }, neverShareable: { type: 'boolean' } } } } }, async (request) => {
    const params = request.params as { sourceId: string; fieldName: string }; const result = updateSourceField(params.sourceId, params.fieldName, request.body as { inferredType?: string; sensitiveKinds?: string[]; description?: string; neverShareable?: boolean }); if (!result) throw fail(404, 'Source field not found.'); return result;
  });
  app.get('/api/v1/security/status', async () => ({ mode: masterKeyFromEnvironment() ? 'encrypted' : 'ephemeral', retentionAvailable: Boolean(masterKeyFromEnvironment()), rawPersistenceDefault: false }));
  app.post('/api/v1/target-schema/normalize', { schema: { body: { ...objectBody, required: ['mode', 'value'], properties: { mode: { enum: ['json_schema', 'sample', 'visual'] }, value: {} } } } }, async (request) => {
    const body = request.body as { mode: TargetMode; value: unknown };
    return normalizeTarget(body.mode, body.value);
  });
  app.post('/api/v1/adapters/:adapterId/target-schema', { schema: { body: { ...objectBody, required: ['name', 'mode', 'value'], properties: { name: { type: 'string', minLength: 1, maxLength: 100 }, mode: { enum: ['json_schema', 'sample', 'visual'] }, value: {} } } } }, async (request, reply) => {
    const body = request.body as { name: string; mode: TargetMode; value: unknown }; const normalized = normalizeTarget(body.mode, body.value);
    const saved = attachTargetSchema((request.params as { adapterId: string }).adapterId, { name: body.name, schema: normalized.schema }); if (!saved) throw fail(404, 'Adapter not found.'); return reply.status(201).send({ target: saved, fields: normalized.fields });
  });
  app.post('/api/v1/adapters/:adapterId/suggestions/heuristic', async (request) => {
    const adapterId=(request.params as {adapterId:string}).adapterId; const workspace=getAdapter(adapterId); if(!workspace)throw fail(404,'Adapter not found.'); const source=workspace.sources.find((item)=>item.status==='ready'&&item.profile); const target=workspace.target as {schema_json?:string}|null; if(!source?.profile||!target?.schema_json)throw fail(409,'Profile a source and define a target before generating suggestions.'); const fields=importJsonSchema(JSON.parse(target.schema_json)).fields; return { suggestions:suggestMappings((source.profile as {fields:MatchSourceField[]}).fields,fields,listMappingMemory(adapterId) as MappingMemory[]), generatedAt:new Date().toISOString(), provider:'deterministic' };
  });
  app.patch('/api/v1/adapters/:adapterId/mappings', { schema: { body: { ...objectBody, required:['mappings','ignoredSources'], properties: { mappings:{type:'array',maxItems:1000,items:{type:'object'}}, ignoredSources:{type:'array',maxItems:500,items:{type:'object',required:['name'],properties:{name:{type:'string',minLength:1,maxLength:300},reason:{type:'string',maxLength:500}}}} } } } }, async (request) => {
    const adapterId=(request.params as {adapterId:string}).adapterId; const workspace=getAdapter(adapterId); if(!workspace)throw fail(404,'Adapter not found.'); const body=request.body as {mappings:Array<Record<string,unknown>>;ignoredSources:Array<{name:string;reason?:string}>}; const source=workspace.sources.find((item)=>item.status==='ready'&&item.profile); const target=workspace.target as {schema_json?:string}|null; if(!source?.profile||!target?.schema_json)throw fail(409,'Mapping requires a profiled source and target schema.'); const sourceFields=(source.profile as {fields:MatchSourceField[]}).fields; const sourceNames=new Set(sourceFields.map((field)=>field.name)); const targetNames=new Set(importJsonSchema(JSON.parse(target.schema_json)).fields.filter((field)=>field.type!=='object').map((field)=>field.path)); const statuses=new Set(['unmapped','suggested','approved','rejected','needs_clarification','invalid','intentionally_ignored','deprecated']);
    for(const mapping of body.mappings){if(!mappingSchema.safeParse(mapping).success||typeof mapping.target!=='string'||!targetNames.has(mapping.target)||!Array.isArray(mapping.sources)||mapping.sources.some((name)=>typeof name!=='string'||!sourceNames.has(name))||typeof mapping.status!=='string'||!statuses.has(mapping.status))throw fail(400,`Invalid mapping for ${String(mapping.target??'unknown target')}.`);}
    for(const ignored of body.ignoredSources){const field=sourceFields.find((item)=>item.name===ignored.name);if(!field)throw fail(400,`Unknown ignored source field ${ignored.name}.`);if((field.candidateIdentifier||field.neverShareable||field.sensitiveKinds?.some((kind)=>kind==='restricted'||kind==='financial'))&&!ignored.reason?.trim())throw fail(400,`A reason is required to ignore ${ignored.name}.`);}
    const saved=saveMappingDraft(adapterId,body);if(!saved)throw fail(404,'Adapter not found.');return{draft:saved,savedAt:new Date().toISOString()};
  });
}
