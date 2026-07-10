import ExcelJS from 'exceljs';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const CANONICAL_HEADERS = [
  'item_code',
  'product_name',
  'alternate_title',
  'mrp',
  'selling_price',
  'stock_status',
  'weight',
  'weight_unit',
  'category_code',
  'tax_rate',
  'available_on',
  'barcode',
  'description',
  'brand',
  'currency',
  'supplier_region',
  'pack_size',
  'unit',
  'color',
  'size',
  'material',
  'hsn_code',
  'image_url',
  'supplier_name',
  'supplier_email',
  'supplier_phone',
  'min_order_qty',
  'max_order_qty',
  'lead_time_days',
  'is_active',
  'warehouse_code',
  'batch_code',
  'expiry_date',
  'manufacturer',
  'manufacturer_address',
  'notes',
  'created_at',
  'updated_at',
] as const;

export const DRIFT_HEADERS = CANONICAL_HEADERS.map((field) =>
  field === 'item_code' ? 'product_code' : field === 'tax_rate' ? 'country_of_origin' : field,
);

export async function generateCanonicalWorkbook(rowCount = 20_000): Promise<Buffer> {
  return generateWorkbook(1, rowCount);
}

export async function generateCanonicalDriftWorkbook(rowCount = 20_000): Promise<Buffer> {
  return generateWorkbook(2, rowCount);
}

async function generateWorkbook(version: 1 | 2, rowCount: number): Promise<Buffer> {
  const directory = mkdtempSync(join(tmpdir(), 'morphism-canonical-'));
  const path = join(directory, `supplier_catalogue_v${version}.xlsx`);
  try {
    const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
      filename: path,
      useSharedStrings: false,
      useStyles: false,
    });
    const products = workbook.addWorksheet('Products');
    const instructions = workbook.addWorksheet('Instructions');
    instructions.state = 'hidden';
    products.addRow(version === 1 ? [...CANONICAL_HEADERS] : DRIFT_HEADERS).commit();
    instructions
      .addRow(['This hidden sheet is intentionally ignored by the selected logical dataset.'])
      .commit();
    instructions.commit();
    for (let index = 0; index < rowCount; index += 1) {
      const sku =
        version === 1 && index === 4_000 ? '' : `SKU-${String(index + 1).padStart(6, '0')}`;
      const barcode =
        version === 2 && index % 2 === 0
          ? ''
          : index === 12 || index === 13
            ? '8901000000012'
            : `8901${String(index).padStart(9, '0')}`;
      const stockValues =
        version === 2 ? ['IN_STOCK', 'LOW', 'OUT', 'BACKORDER'] : ['IN_STOCK', 'LOW', 'OUT'];
      const stock =
        version === 1 && index === 14 ? 'UNKNOWN' : stockValues[index % stockValues.length];
      const weightValue = index === 15 ? 'not-a-weight' : String(0.1 + (index % 100) / 10);
      const weight =
        version === 2 && index !== 15 ? `${weightValue} ${index % 2 ? 'kg' : 'g'}` : weightValue;
      const mrp =
        index === 10 ? '-₹100.00' : `₹${(1_000 + (index % 500)).toLocaleString('en-IN')}.00`;
      const date = index === 11 ? '31/02/2026' : index % 2 ? '10/07/2026' : '2026-07-10';
      products
        .addRow([
          sku,
          `Product ${index + 1}`,
          index % 7 ? '' : `Alternate ${index + 1}`,
          mrp,
          `₹${900 + (index % 500)}.00`,
          stock,
          weight,
          index % 2 ? 'kg' : 'g',
          `CAT-${index % 12}`,
          version === 2 ? 'IN' : index % 2 ? '18' : '0.18',
          date,
          barcode,
          `Supplier product ${index + 1}`,
          `Brand ${index % 20}`,
          'INR',
          'WEST',
          String((index % 5) + 1),
          'piece',
          ['red', 'blue', 'green'][index % 3],
          ['S', 'M', 'L'][index % 3],
          'mixed',
          `HSN${index % 50}`,
          `https://example.invalid/image/${index}`,
          'Acme Supplies',
          `contact${index % 10}@example.com`,
          `+9198765${String(index % 100_000).padStart(5, '0')}`,
          '1',
          '100',
          String(index % 30),
          index % 4 ? 'YES' : 'NO',
          `WH-${index % 5}`,
          `BATCH-${index % 100}`,
          '31/12/2027',
          'Acme Manufacturing',
          '42 Industrial Estate, Pune',
          '',
          '2026-07-01T10:00:00+05:30',
          '2026-07-10T10:00:00+05:30',
        ])
        .commit();
    }
    products.commit();
    await workbook.commit();
    return readFileSync(path);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
