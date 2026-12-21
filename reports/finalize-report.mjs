import ExcelJS from 'exceljs';
import path from 'node:path';

const file = path.resolve(import.meta.dirname, 'LocalPlay-Canada-Relocation-Report.xlsx');
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(file);
const ws = wb.getWorksheet('Read Me');
for (const row of ws.getRows(1, ws.rowCount) ?? []) {
  const label = row.getCell(1).value;
  if (label === 'Latest regional age data') {
    row.getCell(2).value = 'Statistics Canada publishes 2024/2025 migration components by age at census-division level in Table 17-10-0153-01. Because those values are net components—not gross newcomer arrivals—they are cited as a supplementary source and are not mixed with the exact 2021 municipal arrival counts in this workbook.';
  }
  if (label === 'Vintage') {
    row.getCell(2).value = 'Municipality mobility, family and age counts: 2021 Census (latest complete, nationally consistent municipality-level release). Supplementary regional source: July 1, 2024 to June 30, 2025.';
  }
}
await wb.xlsx.writeFile(file);
console.log(file);
