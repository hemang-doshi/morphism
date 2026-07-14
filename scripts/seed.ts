import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { generateCanonicalWorkbook } from '../examples/supplier-catalogue/generate.js';
import { queryGet, queryRun } from '../packages/database/src/index.js';
import { parseSource } from '../packages/parsers/src/index.js';
import { profileDataset } from '../packages/profiler/src/index.js';
import { importJsonSchema } from '../packages/schema/src/index.js';

async function seed() {
  const exists = await queryGet("SELECT id FROM projects WHERE id='prj_sample'");
  if (exists && process.env.MORPHISM_FORCE_SEED !== '1') {
    console.log('Morphism sample project already present');
    return;
  }

  const workbook = await generateCanonicalWorkbook();
  const parsed = await parseSource(workbook, {
    fileName: 'supplier_catalogue_v1.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    selectedSheet: 'Products',
  });
  const profile = profileDataset(parsed);

  if (exists) {
    await queryRun(
      "UPDATE source_artifacts SET profile_json=?,row_count=?,field_count=? WHERE id='src_sample'",
      [JSON.stringify(profile), profile.rowCount, profile.fieldCount],
    );
    console.log('Refreshed canonical sample profile');
    return;
  }

  const targetSchema = JSON.parse(
    readFileSync(
      new URL('../examples/supplier-catalogue/marketplace-product.schema.json', import.meta.url),
      'utf8',
    ),
  ) as Record<string, unknown>;
  importJsonSchema(targetSchema);

  const createdAt = new Date().toISOString();
  const sourceChecksum = `sha256:${createHash('sha256').update(workbook).digest('hex')}`;
  const schemaJson = JSON.stringify(targetSchema);
  const targetChecksum = `sha256:${createHash('sha256').update(schemaJson).digest('hex')}`;

  await queryRun(
    "INSERT INTO projects(id,organisation_id,name,description,partner_name,status,created_by,created_at,updated_at) VALUES ('prj_sample','org_local','Acme supplier catalogue','Canonical local-first V1 workflow','Acme Supplies','active','usr_local',?,?) ON CONFLICT(id) DO NOTHING",
    [createdAt, createdAt],
  );
  // Insert adapter without active_draft_version_id first (circular FK: adapter↔contract_versions)
  await queryRun(
    "INSERT INTO adapters(id,project_id,name,description,active_draft_version_id,created_at,updated_at) VALUES ('adp_sample','prj_sample','Product catalogue','38 source fields into the marketplace product contract',NULL,?,?) ON CONFLICT(id) DO NOTHING",
    [createdAt, createdAt],
  );
  await queryRun(
    "INSERT INTO source_artifacts(id,adapter_id,filename,format,checksum,size_bytes,row_count,field_count,selected_sheet,retention_mode,profile_json,status,created_by,created_at) VALUES ('src_sample','adp_sample','supplier_catalogue_v1.xlsx','xlsx',?,?,?,?, 'Products','sample_generated',?,'ready','usr_local',?) ON CONFLICT(id) DO NOTHING",
    [sourceChecksum, workbook.length, profile.rowCount, profile.fieldCount, JSON.stringify(profile), createdAt],
  );
  await queryRun(
    "INSERT INTO target_schemas(id,organisation_id,name,version,schema_json,checksum,created_by,created_at) VALUES ('tgt_sample','org_local','Marketplace Product',1,?,?,'usr_local',?) ON CONFLICT(id) DO NOTHING",
    [schemaJson, targetChecksum, createdAt],
  );
  await queryRun(
    "INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) VALUES ('ctv_sample','adp_sample','draft',?,'src_sample','tgt_sample','usr_local',?) ON CONFLICT(id) DO NOTHING",
    [
      JSON.stringify({
        spec: 'morphism.contract.v1',
        metadata: { name: 'acme-supplier-catalogue', version: '0.1.0', status: 'draft' },
      }),
      createdAt,
    ],
  );
  // Now link the adapter to its draft contract version
  await queryRun(
    "UPDATE adapters SET active_draft_version_id='ctv_sample' WHERE id='adp_sample'",
    [],
  );

  console.log(`Seeded canonical sample: ${profile.rowCount} rows × ${profile.fieldCount} fields`);
}

void seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
