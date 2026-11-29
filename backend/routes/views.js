const router = require('express').Router();
const { catalog, runQuery, describe } = require('../config/viewCatalog');
const { buildExcelBuffer, buildCsvText } = require('../services/viewExport');

const export_max_rows = 50000;

const checkSource = (req, res, next) => {
  if (!catalog[req.params.source])
    return res.status(404).json({ error: 'Unknown data source' });
  next();
};

// Field metadata
router.get('/:source/fields', checkSource, (req, res) => {
  res.json(describe(req.params.source));
});

// Server-side filtered / sorted / paginated data
router.post('/:source/query', checkSource, async (req, res) => {
  try {
    const body     = req.body || {};
    const page     = Math.max(1, parseInt(body.page) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(body.pageSize) || 20));
    const { columns, filters, sort } = body;

    const result = await runQuery(
      req.params.source, { columns, filters, sort }, { page, pageSize });
    res.json({ ...result, page, pageSize });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// export every row of the view as an Excel or CSV file
router.post('/:source/export', checkSource, async (req, res) => {
  try {
    const sourceName = req.params.source;
    const { columns, filters, sort } = req.body || {};
    const format = req.body?.format === 'csv' ? 'csv' : 'xlsx';

    const result = await runQuery(
      sourceName,
      { columns, filters, sort },
      { all: true, maxRows: export_max_rows }
    );

    if (result.total > export_max_rows) {
      return res.status(400).json({
        error: `Too many rows to export (${result.total}). `
             + `The limit is ${export_max_rows}. Narrow the filters and try again.`
      });
    }

    // Use the checked column list cause unknown columns were already removed
    const columnKeys = result.config.columns;
    const today      = new Date().toISOString().slice(0, 10);
    const fileName   = `${sourceName}_${today}.${format}`;

    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send(buildCsvText(sourceName, columnKeys, result.rows));
    }

    const buffer = await buildExcelBuffer(sourceName, columnKeys, result.rows);
    res.setHeader('Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(Buffer.from(buffer));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

module.exports = router;