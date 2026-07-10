import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { generateCanonicalWorkbook } from '../examples/supplier-catalogue/generate.js';
import { openDatabase } from '../packages/database/src/index.js';
import { parseSource } from '../packages/parsers/src/index.js';
import { profileDataset } from '../packages/profiler/src/index.js';
import { importJsonSchema } from '../packages/schema/src/index.js';

async function seed() {
  const { sqlite } = openDatabase();
  try {
    const exists = Boolean(sqlite.prepare("SELECT id FROM projects WHERE id='prj_sample'").get()); if (exists && process.env.MORPHISM_FORCE_SEED !== '1') { console.log('Morphism sample project already present'); return; }
    const workbook = await generateCanonicalWorkbook(); const parsed = await parseSource(workbook, { fileName: 'supplier_catalogue_v1.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', selectedSheet: 'Products' }); const profile = profileDataset(parsed);
    if (exists) { sqlite.prepare("UPDATE source_artifacts SET profile_json=?,row_count=?,field_count=? WHERE id='src_sample'").run(JSON.stringify(profile), profile.rowCount, profile.fieldCount); console.log('Refreshed canonical sample profile'); return; }
    const targetSchema = JSON.parse(readFileSync(new URL('../examples/supplier-catalogue/marketplace-product.schema.json', import.meta.url), 'utf8')) as Record<string, unknown>; importJsonSchema(targetSchema);
    const createdAt = new Date().toISOString(); const sourceChecksum = `sha256:${createHash('sha256').update(workbook).digest('hex')}`; const schemaJson = JSON.stringify(targetSchema); const targetChecksum = `sha256:${createHash('sha256').update(schemaJson).digest('hex')}`;
    sqlite.exec('BEGIN IMMEDIATE');
    sqlite.prepare("INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES ('prj_sample','org_local','Acme supplier catalogue','Canonical local-first V1 workflow','Acme Supplies','active','usr_local',?,?)").run(createdAt, createdAt);
    sqlite.prepare("INSERT INTO adapters(id,project_id,name,description,active_draft_version_id,created_at,updated_at) VALUES ('adp_sample','prj_sample','Product catalogue','38 source fields into the marketplace product contract','ctv_sample',?,?)").run(createdAt, createdAt);
    sqlite.prepare("INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,selected_sheet,retention_mode,profile_json,status,created_by,created_at) VALUES ('src_sample','adp_sample','supplier_catalogue_v1.xlsx','xlsx',?,?,?,?, 'Products','sample_generated',?,'ready','usr_local',?)").run(sourceChecksum, workbook.length, profile.rowCount, profile.fieldCount, JSON.stringify(profile), createdAt);
    sqlite.prepare("INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES ('tgt_sample','org_local','Marketplace Product',1,?,?,'usr_local',?)").run(schemaJson, targetChecksum, createdAt);
    sqlite.prepare("INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES ('ctv_sample','adp_sample','draft',?,'src_sample','tgt_sample','usr_local',?)").run(JSON.stringify({ spec: 'morphism.contract.v1', metadata: { name: 'acme-supplier-catalogue', version: '0.1.0', status: 'draft' } }), createdAt);
    sqlite.exec('COMMIT'); console.log(`Seeded canonical sample: ${profile.rowCount} rows × ${profile.fieldCount} fields`);
  } catch (error) { try { sqlite.exec('ROLLBACK'); } catch { /* transaction did not start */ } throw error; } finally { sqlite.close(); }
}

void seed();
