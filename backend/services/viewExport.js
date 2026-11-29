const ExcelJS = require('exceljs');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const { catalog } = require('../config/viewCatalog');

// Here it describe numbers and dates format in excel file
const excel_number_formats = {
    datetime: 'yyyy-mm-dd hh:mm:ss',
    date: 'yyyy-mm-dd',
    hours: '0.00'
};

//Columns width in excel
const column_widths = {
    datetime: 20, date: 12, hours: 14, boolean: 10, enum: 18,
    number: 10, string: 18, employee: 24, schedule: 22
};

function headerText(field) {
    return field.type === 'hours' ? `${field.label} (hours)` : field.label;
}

// the value that will be written in excel
function excelValue(field, value) {
    if (value === null || value === undefined) return null;

    switch (field.type) {
        case 'datetime': return new Date(value);
        case 'date': return new Date(`${value}T00:00:00Z`);
        case 'boolean': return value ? 'Yes' : 'No';
        case 'enum': return String(value).replace(/_/g, ' ');
        default: return value;
    }
}

// the value that will be written in a csv file
function csvValue(field, value) {
    if (value === null || value === undefined) return '';

    switch (field.type) {
        case 'datetime': return dayjs.utc(value).format('YYYY-MM-DD HH:mm:ss');
        case 'boolean': return value ? 'Yes' : 'No';
        case 'enum': return String(value).replace(/_/g, ' ');
        default: return String(value);
    }
}
// when csv cell include comma, quote and line break, it will put quotes around there
function csvCell(text) {
    const needsQuotes = /[",;\r\n]/.test(text);
    const escaped = text.replace(/"/g, '""');
    return needsQuotes ? `"${escaped}"` : escaped;
}

// build excel file and return it as a buffer
async function buildExcelBuffer(sourceName, columnKeys, rows) {
    const source = catalog[sourceName];
    const fields = source.fields;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(source.label);

    sheet.columns = columnKeys.map(key => {
        const field = fields[key];
        return {
            header: headerText(field),
            key,
            width: column_widths[field.type] || 18,
            style: excel_number_formats[field.type] ? { numFmt: excel_number_formats[field.type] } : {}
        };
    });

    for (const row of rows) {
        sheet.addRow(columnKeys.map(key => excelValue(fields[key], row[key])));
    }

    //bold and sticky header
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: columnKeys.length }
    };

    return workbook.xlsx.writeBuffer();
}

// build csv text. first character is byte order mark
// so excel could read special character
function buildCsvText(sourceName, columnKeys, rows) {
    const fields = catalog[sourceName].fields;
    const headerLine = columnKeys
      .map(key => csvCell(headerText(fields[key])))
      .join(',');
    
    const dataLines = rows.map(row => 
        columnKeys.map(key => csvCell(csvValue(fields[key], row[key])))
          .join(',')
    );
    return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
}

module.exports = { buildExcelBuffer, buildCsvText };

