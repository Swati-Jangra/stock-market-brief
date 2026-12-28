const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('csv-parse/sync');
const ExcelJS = require('exceljs');
const Decimal = require('decimal.js');
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

const COLUMNS = ['date', 'symbol', 'name', 'sector', 'open', 'high', 'low', 'close', 'volume'];

function checkHeader(cells) {
  const header = cells.map((value) => String(value ?? '').trim().toLowerCase());
  if (header.length !== COLUMNS.length || header.slice().sort().join(',') !== COLUMNS.slice().sort().join(',')) {
    throw new Error(`columns must be exactly ${COLUMNS.join(',')}, got ${header.join(',')}`);
  }
  return header;
}

function asText(value) {
  if (value == null) return '';
  if (value instanceof Date) {
    if (value.getUTCHours() === 0 && value.getUTCMinutes() === 0 && value.getUTCSeconds() === 0) {
      return value.toISOString().slice(0, 10);
    }
  }
  if (typeof value === 'number' && Number.isInteger(value)) return String(value);
  return String(value).trim();
}

async function readRows(filePath) {
  if (filePath.toLowerCase().endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error('The workbook has no worksheets');
    let header = checkHeader(sheet.getRow(1).values.slice(1));
    const rows = [];
    sheet.eachRow((worksheetRow, line) => {
      if (line === 1) return;
      const values = worksheetRow.values.slice(1).map(asText);
      if (!values.some(Boolean)) return;
      const row = Object.fromEntries(header.map((column, index) => [column, values[index] ?? '']));
      if (values.length > header.length) row[null] = values.slice(header.length);
      rows.push([line, row]);
    });
    return rows;
  }

  const input = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const records = parse(input, { bom: true, relax_column_count: true, skip_empty_lines: true });
  if (!records.length) throw new Error(`columns must be exactly ${COLUMNS.join(',')}`);
  const header = checkHeader(records[0]);
  const rows = [];
  for (let index = 1; index < records.length; index += 1) {
    const values = records[index].map((value) => String(value ?? '').trim());
    if (!values.some(Boolean)) continue;
    const row = Object.fromEntries(header.map((column, columnIndex) => [column, values[columnIndex] ?? '']));
    if (values.length > header.length) row[null] = values.slice(header.length);
    rows.push([index + 1, row]);
  }
  return rows;
}

function parseRow(row) {
  if (Object.prototype.hasOwnProperty.call(row, 'null') || row[null] || Object.values(row).some((value) => value == null)) {
    throw new Error('wrong number of fields');
  }
  const values = Object.fromEntries(COLUMNS.map((column) => [column, String(row[column] ?? '').trim()]));
  const missing = COLUMNS.filter((column) => !values[column]);
  if (missing.length) throw new Error(`missing ${missing.join(', ')}`);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) throw new Error('invalid date');
  const date = new Date(`${values.date}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== values.date) {
    throw new Error('invalid date');
  }

  const prices = {};
  for (const column of ['open', 'high', 'low', 'close']) {
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(values[column]) || new Decimal(values[column]).lte(0)) {
      throw new Error(`invalid ${column}`);
    }
    prices[column] = values[column];
  }
  const o = new Decimal(prices.open);
  const h = new Decimal(prices.high);
  const l = new Decimal(prices.low);
  const c = new Decimal(prices.close);
  if (h.lt(Decimal.max(o, c, l)) || l.gt(Decimal.min(o, c))) {
    throw new Error('invalid OHLC relationship');
  }
  if (!/^\d{1,18}$/.test(values.volume)) throw new Error('invalid volume');

  return {
    date,
    symbol: values.symbol.toUpperCase(),
    name: values.name,
    sector: values.sector,
    open: prices.open,
    high: prices.high,
    low: prices.low,
    close: prices.close,
    volume: BigInt(values.volume),
  };
}

function classify(rows) {
  const rejected = [];
  const parsed = [];
  for (const [line, row] of rows) {
    try {
      parsed.push([line, parseRow(row), row]);
    } catch (error) {
      rejected.push([line, 'invalid', error.message, row]);
    }
  }

  const details = new Map();
  for (const [, record] of parsed) {
    if (!details.has(record.symbol)) details.set(record.symbol, new Set());
    details.get(record.symbol).add(`${record.name}\u0000${record.sector}`);
  }

  const groups = new Map();
  for (const [line, record, row] of parsed) {
    if (details.get(record.symbol).size > 1) {
      rejected.push([line, 'conflict', 'symbol has differing name or sector', row]);
      continue;
    }
    const key = `${record.symbol}\u0000${record.date.toISOString().slice(0, 10)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([line, record, row]);
  }

  const valid = [];
  for (const group of groups.values()) {
    const unique = new Map();
    for (const [, record] of group) {
      unique.set(JSON.stringify([record.open, record.high, record.low, record.close, record.volume.toString()]), record);
    }
    if (unique.size > 1) {
      for (const [line, , row] of group) {
        rejected.push([line, 'conflict', 'same symbol and date, different values', row]);
      }
    } else {
      valid.push(group[0][1]);
      for (const [line, , row] of group.slice(1)) {
        rejected.push([line, 'duplicate', `same as line ${group[0][0]}`, row]);
      }
    }
  }
  rejected.sort((a, b) => a[0] - b[0]);
  return { valid, rejected };
}

async function save(url, records) {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    return await prisma.$transaction(async (tx) => {
      const result = { imported: 0, already_present: 0, conflicts: [] };
      for (const record of records) {
        let instrument = await tx.instrument.findUnique({ where: { symbol: record.symbol } });
        if (!instrument) {
          instrument = await tx.instrument.create({
            data: { symbol: record.symbol, name: record.name, sector: record.sector },
          });
        }
        if (instrument.name !== record.name || instrument.sector !== record.sector) {
          result.conflicts.push([record, 'name or sector differs from stored instrument']);
          continue;
        }
        const existing = await tx.dailyPrice.findUnique({
          where: { instrumentId_date: { instrumentId: instrument.id, date: record.date } },
        });
        if (!existing) {
          await tx.dailyPrice.create({
            data: {
              instrumentId: instrument.id,
              date: record.date,
              open: record.open,
              high: record.high,
              low: record.low,
              close: record.close,
              volume: record.volume,
            },
          });
          result.imported += 1;
          continue;
        }
        const equal = ['open', 'high', 'low', 'close'].every((column) =>
          new Decimal(existing[column].toString()).eq(new Decimal(record[column])));
        if (equal && existing.volume === record.volume) {
          result.already_present += 1;
        } else {
          result.conflicts.push([record, 'differs from stored record']);
        }
      }
      return result;
    });
  } finally {
    await prisma.$disconnect();
  }
}

async function run(filePath, url, logPath = 'data/logs/rejected_rows.csv') {
  const rows = await readRows(filePath);
  const { valid, rejected } = classify(rows);
  const result = await save(url, valid);
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  const output = ['line,type,reason,row'];
  for (const [line, kind, reason, row] of rejected) {
    const rowJson = JSON.stringify(Object.values(row));
    output.push([line, kind, reason, rowJson].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','));
  }
  for (const [record, reason] of result.conflicts) {
    output.push(`,"conflict","${reason}","${record.symbol} ${record.date.toISOString().slice(0, 10)}"`);
  }
  fs.writeFileSync(logPath, `${output.join('\n')}\n`, 'utf8');

  const count = (kind) => rejected.filter((item) => item[1] === kind).length;
  return {
    total_rows: rows.length,
    imported: result.imported,
    already_present: result.already_present,
    duplicates_skipped: count('duplicate'),
    invalid_skipped: count('invalid'),
    conflicts_skipped: count('conflict') + result.conflicts.length,
  };
}

if (require.main === module) {
  if (process.argv.length !== 3 || (!process.env.DATABASE_URL && !process.env.EXTERNAL_DATABASE_URL)) {
    console.error('Usage: DATABASE_URL=... node importer/import_stocks.js data/raw/stocks.csv (or .xlsx)');
    process.exit(1);
  }
  run(process.argv[2], process.env.EXTERNAL_DATABASE_URL || process.env.DATABASE_URL)
    .then((summary) => console.log(JSON.stringify(summary, null, 2)))
    .catch((error) => {
      process.stderr.write(`Import failed, nothing was saved (${error.constructor.name}).\n`);
      process.exit(2);
    });
}

module.exports = { COLUMNS, checkHeader, readRows, parseRow, classify, save, run };
