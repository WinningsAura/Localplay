import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import unzipper from 'unzipper';
import { parse } from 'csv-parse';
import ExcelJS from 'exceljs';

const base = path.resolve(import.meta.dirname);
const sourceDir = path.join(base, 'sources');
const outputFile = path.join(base, 'LocalPlay-Canada-Relocation-Report.xlsx');
const outputCsv = path.join(base, 'LocalPlay-Canada-Municipality-Relocation-Data.csv');

const provinceByCode = {
  '10': 'Newfoundland and Labrador', '11': 'Prince Edward Island',
  '12': 'Nova Scotia', '13': 'New Brunswick', '24': 'Quebec',
  '35': 'Ontario', '46': 'Manitoba', '47': 'Saskatchewan',
  '48': 'Alberta', '59': 'British Columbia', '60': 'Yukon',
  '61': 'Northwest Territories', '62': 'Nunavut'
};

const profileIds = new Set([
  1, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
  71, 76, 78, 81, 84, 86, 90,
  1974, 1975, 1976, 1977, 1978, 1979, 1980, 1981, 1982,
  1983, 1984, 1985, 1986, 1987, 1988, 1989, 1990, 1991
]);

function num(v) {
  if (v === null || v === undefined || v === '' || v === '..' || v === '...') return null;
  const n = Number(String(v).replaceAll(',', ''));
  return Number.isFinite(n) ? n : null;
}

function sum(...values) {
  const usable = values.filter(v => Number.isFinite(v));
  return usable.length ? usable.reduce((a, b) => a + b, 0) : null;
}

function geographyType(name) {
  const m = name.match(/,\s*([^,]+?)\s*\(([^)]+)\)$/);
  return m ? `${m[1]} (${m[2]})` : '';
}

function plainName(name) {
  return name.replace(/,\s*[^,]+?\s*\([^)]+\)$/, '');
}

async function csvStreamFromZip(zipPath, matcher) {
  const directory = await unzipper.Open.file(zipPath);
  const entry = directory.files.find(f => matcher(f.path));
  if (!entry) throw new Error(`CSV not found in ${zipPath}`);
  return entry.stream().pipe(parse({ columns: true, bom: true, relax_column_count: true }));
}

async function buildCdMap() {
  const map = new Map();
  const rows = await csvStreamFromZip(path.join(sourceDir, 'census-divisions.zip'), p => /English_CSV_data\.csv$/i.test(p));
  for await (const row of rows) {
    if (Number(row.CHARACTERISTIC_ID) !== 1) continue;
    map.set(String(row.ALT_GEO_CODE).padStart(4, '0').slice(0, 4), row.GEO_NAME);
  }
  return map;
}

async function readMunicipalProfiles(cdMap) {
  const zipFiles = fs.readdirSync(sourceDir)
    .filter(n => /^(nl|pe|ns|nb|qc|ontario|mb|sk|ab|bc|yt|nt|nu)-csd\.zip$/i.test(n));
  const geos = new Map();
  for (const file of zipFiles) {
    const rows = await csvStreamFromZip(path.join(sourceDir, file), p => /English_CSV_data\.csv$/i.test(p));
    for await (const row of rows) {
      const id = Number(row.CHARACTERISTIC_ID);
      if (!profileIds.has(id)) continue;
      const code = String(row.ALT_GEO_CODE).padStart(7, '0');
      let rec = geos.get(code);
      if (!rec) {
        const cdCode = code.slice(0, 4);
        rec = {
          code, dguid: row.DGUID, rawName: row.GEO_NAME,
          municipality: plainName(row.GEO_NAME), type: geographyType(row.GEO_NAME),
          province: provinceByCode[code.slice(0, 2)] ?? code.slice(0, 2),
          cdCode, region: cdMap.get(cdCode) ?? '', values: {}
        };
        geos.set(code, rec);
      }
      rec.values[id] = num(row.C1_COUNT_TOTAL);
    }
  }

  const output = [];
  for (const rec of geos.values()) {
    const v = rec.values;
    const population = v[1];
    if (!population || population <= 0) continue;
    const families = v[78];
    const familiesWithChildren = sum(v[81], v[84], v[86]);
    const avgFamilySize = v[76];
    const personsInFamilies = v[90];
    const arrived1y = v[1978];
    const familyShare = population ? (personsInFamilies ?? 0) / population : null;
    const familyUnitProxy = arrived1y != null && avgFamilySize
      ? Math.round(arrived1y * Math.min(1, familyShare || 0) / avgFamilySize) : null;
    const childFamilyShare = families ? (familiesWithChildren ?? 0) / families : null;
    const childFamilyProxy = familyUnitProxy != null && childFamilyShare != null
      ? Math.round(familyUnitProxy * childFamilyShare) : null;

    output.push({
      Province: rec.province,
      'Region / district / county': rec.region,
      'Census division code': rec.cdCode,
      Municipality: rec.municipality,
      'Municipality type': rec.type,
      'Census subdivision code': rec.code,
      Population: population,
      'New residents — 1 year': arrived1y,
      'From another municipality in same province — 1 year': v[1980],
      'From another province — 1 year': v[1981],
      'From another country — 1 year': v[1982],
      'New residents — 5 years': v[1987],
      'From another municipality in same province — 5 years': v[1989],
      'From another province — 5 years': v[1990],
      'From another country — 5 years': v[1991],
      'Estimated incoming family units — 1 year (planning proxy)': familyUnitProxy,
      'Estimated incoming families with children — 1 year (planning proxy)': childFamilyProxy,
      'All census families': families,
      'Families with children': familiesWithChildren,
      'Average census family size': avgFamilySize,
      'Age 0–4 population': v[10],
      'Age 5–9 population': v[11],
      'Age 10–14 population': v[12],
      'Age 15–19 population': v[14],
      'Age 20–24 population': v[15],
      'Age 25–34 population': sum(v[16], v[17]),
      'Age 35–44 population': sum(v[18], v[19]),
      'Age 45–54 population': sum(v[20], v[21]),
      'Age 55–64 population': sum(v[22], v[23]),
      'Age 65+ population': v[24],
      'New-resident share — 1 year': arrived1y != null ? arrived1y / population : null,
      'New-resident share — 5 years': v[1987] != null ? v[1987] / population : null,
      DGUID: rec.dguid
    });
  }
  return output.sort((a, b) => (b['New residents — 1 year'] ?? -1) - (a['New residents — 1 year'] ?? -1));
}

function aggregate(rows, keyField) {
  const numericFields = Object.keys(rows[0]).filter(k => typeof rows.find(r => r[k] != null)?.[k] === 'number')
    .filter(k => !k.includes('share') && k !== 'Average census family size');
  const groups = new Map();
  for (const row of rows) {
    const key = row[keyField] || 'Unspecified';
    if (!groups.has(key)) groups.set(key, { [keyField]: key });
    const out = groups.get(key);
    for (const f of numericFields) out[f] = (out[f] ?? 0) + (row[f] ?? 0);
  }
  for (const out of groups.values()) {
    out['New-resident share — 1 year'] = out.Population ? out['New residents — 1 year'] / out.Population : null;
    out['New-resident share — 5 years'] = out.Population ? out['New residents — 5 years'] / out.Population : null;
    out['Average census family size'] = out['All census families'] ?
      (out.Population / out['All census families']) : null;
  }
  return [...groups.values()].sort((a, b) => (b['New residents — 1 year'] ?? 0) - (a['New residents — 1 year'] ?? 0));
}

async function readLatestCdAgeMigration() {
  const rows = await csvStreamFromZip(path.join(sourceDir, '17100153-eng.zip'), p => p === '17100153.csv');
  const wantedAges = new Set(['0 to 4 years', '5 to 9 years', '10 to 14 years', '15 to 19 years',
    '20 to 24 years', '25 to 34 years', '35 to 44 years', '45 to 54 years', '55 to 64 years',
    '65 to 74 years', '75 years and over', 'All ages']);
  const wantedComponents = new Set(['Immigrants', 'Net interprovincial migration', 'Net intraprovincial migration', 'Net non-permanent residents']);
  const byGeo = new Map();
  for await (const row of rows) {
    if (row.REF_DATE !== '2024/2025' || row.Gender !== 'Total - gender') continue;
    if (!wantedAges.has(row['Age group']) || !wantedComponents.has(row['Components of population growth'])) continue;
    if (!String(row.DGUID).startsWith('2021A0003')) continue;
    const key = row.DGUID;
    if (!byGeo.has(key)) byGeo.set(key, { 'Region / district / county': row.GEO, DGUID: key });
    byGeo.get(key)[`${row['Components of population growth']} — ${row['Age group']}`] = num(row.VALUE);
  }
  return [...byGeo.values()].sort((a, b) =>
    ((b['Immigrants — All ages'] ?? 0) + (b['Net interprovincial migration — All ages'] ?? 0) + (b['Net intraprovincial migration — All ages'] ?? 0)) -
    ((a['Immigrants — All ages'] ?? 0) + (a['Net interprovincial migration — All ages'] ?? 0) + (a['Net intraprovincial migration — All ages'] ?? 0)));
}

function csvEscape(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function addSheet(workbook, name, rows, options = {}) {
  const ws = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  if (!rows.length) return ws;
  const headers = options.headers ?? Object.keys(rows[0]);
  ws.columns = headers.map(h => ({ header: h, key: h, width: Math.min(42, Math.max(12, h.length + 2)) }));
  for (const row of rows) ws.addRow(row);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
  ws.getRow(1).height = 34;
  ws.getRow(1).eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF125C66' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
  ws.eachRow((row, rowNum) => {
    if (rowNum > 1 && rowNum % 2 === 0) row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF4F5' } }; });
  });
  headers.forEach((h, i) => {
    if (/share/i.test(h)) ws.getColumn(i + 1).numFmt = '0.0%';
    else if (/Average/.test(h)) ws.getColumn(i + 1).numFmt = '0.0';
    else if (!/code|DGUID/i.test(h)) ws.getColumn(i + 1).numFmt = '#,##0';
  });
  return ws;
}

async function main() {
  const cdMap = await buildCdMap();
  const municipalities = await readMunicipalProfiles(cdMap);
  const provinces = aggregate(municipalities, 'Province');
  const regions = aggregate(municipalities, 'Region / district / county');
  const latestCdAge = process.env.SKIP_LATEST_AGE === '1' ? [] : await readLatestCdAgeMigration();

  const headers = Object.keys(municipalities[0]);
  const csv = [headers.join(','), ...municipalities.map(r => headers.map(h => csvEscape(r[h])).join(','))].join('\n');
  fs.writeFileSync(outputCsv, csv, 'utf8');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'LocalPlay';
  workbook.subject = 'Canada relocation market report for local organizers';
  workbook.created = new Date();

  const overview = workbook.addWorksheet('Read Me');
  overview.columns = [{ width: 30 }, { width: 105 }];
  const readme = [
    ['LOCALPLAY — CANADA RELOCATION REPORT', 'Organizer presentation and market-planning workbook'],
    ['Coverage', `${municipalities.length.toLocaleString()} populated census subdivisions, ${regions.length.toLocaleString()} census divisions, and all 13 provinces/territories.`],
    ['Exact municipality measure', '“New residents” means people whose address one or five years before the 2021 Census was in another municipality in Canada or outside Canada. It excludes moves within the same municipality.'],
    ['Family numbers', 'Statistics Canada does not publish an exact count of relocated family units for every municipality. Family-unit columns are planning proxies: newcomer persons × local share of people living in census families ÷ local average census-family size. The “with children” proxy applies the local share of census families with children.'],
    ['Municipal age columns', 'These are the municipality’s total 2021 population by age—not the age of newcomers. Exact newcomer age distributions are not published for every municipality in a consistent national table.'],
    ['Latest regional age data', 'The “2024-25 Region Age Migration” sheet contains official 2024/2025 immigration and net internal-migration components by census division and age. Net values can be negative and are not gross arrivals.'],
    ['Recommended organizer use', 'Filter Municipality Data to the organizer’s place. Lead with exact 1-year and 5-year newcomer headcounts, source of arrivals, estimated family opportunity, and local child/youth population.'],
    ['Vintage', 'Municipality mobility/family/age: 2021 Census. Latest regional migration by age: July 1, 2024 to June 30, 2025.'],
    ['Source 1', 'Statistics Canada, 2021 Census Profile (Catalogue 98-401-X).'],
    ['Source 2', 'Statistics Canada Table 17-10-0153-01, Components of population change by census division, 2021 boundaries.'],
    ['Important caution', 'Do not present planning-proxy family columns as official Statistics Canada family-migration counts. Use the exact person counts as the primary claim.']
  ];
  readme.forEach(r => overview.addRow(r));
  overview.getRow(1).height = 30;
  overview.getRow(1).eachCell(c => { c.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF125C66' } }; });
  overview.eachRow((r, n) => { r.alignment = { vertical: 'top', wrapText: true }; if (n > 1) r.getCell(1).font = { bold: true, color: { argb: 'FF125C66' } }; });

  addSheet(workbook, 'Province Summary', provinces);
  addSheet(workbook, 'Region District Summary', regions);
  addSheet(workbook, 'Municipality Data', municipalities);
  addSheet(workbook, 'Top 250 Municipalities', municipalities.slice(0, 250));
  if (latestCdAge.length) addSheet(workbook, '2024-25 Region Age Migration', latestCdAge);

  const localPlayNames = new Set(['Barrie', 'Bradford West Gwillimbury', 'Clearview', 'Hamilton', 'Markham', 'New Tecumseth', 'Newmarket', 'Orillia', 'Oshawa', 'Ottawa', 'Penetanguishene', 'Springwater', 'Wasaga Beach', 'Whitby', 'Aurora', 'Milton', 'Brossard']);
  addSheet(workbook, 'LocalPlay Current Markets', municipalities.filter(r => localPlayNames.has(r.Municipality)));

  await workbook.xlsx.writeFile(outputFile);
  console.log(JSON.stringify({ outputFile, outputCsv, municipalities: municipalities.length, regions: regions.length, latestCdAge: latestCdAge.length }, null, 2));
}

main().catch(err => { console.error(err); process.exitCode = 1; });
