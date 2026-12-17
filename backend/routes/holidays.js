const router = require('express').Router();
const { Op } = require('sequelize');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);
const { PublicHoliday } = require('../models');
const { adminOnly } = require('../middleware/auth');
const { writeAuditLog } = require('../services/auditService');
const { syncYear, setSessionHolidayFlag } = require('../services/holidayService');

const isValidDate = (value) => 
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    dayjs.utc(value).isValid() && dayjs.utc(value).format('YYYY-MM-DD') === value;

const isValidYear = (year) => Number.isInteger(year) && year >= 2000 && year <=2100;
const auditValue = (row) => ({
    date: row.holiday_date, name: row.name, source: row.source, excluded: row.excluded
});

// GET /api/holidays?year=2026  (removed days are included, with excluded = true)
router.get('/', async (req, res) => {
  try {
    const year = Number(req.query.year) || dayjs.utc().year();
    if (!isValidYear(year)) return res.status(400).json({ error: 'Invalid year' });

    const rows = await PublicHoliday.findAll({
      where: { holiday_date: { [Op.between]: [`${year}-01-01`, `${year}-12-31`] } },
      order: [['holiday_date', 'ASC']]
    });
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/holidays/sync, it loads the public holidays of that year
router.post('/sync', adminOnly, async (req, res) => {
  try {
    const year = Number(req.body?.year);
    if (!isValidYear(year)) return res.status(400).json({ error: 'Invalid year' });

    const result = await syncYear(year);
    await writeAuditLog({
      req, action: 'CREATE', tableName: 'public_holidays', recordID: `sync-${year}`,
      previousValue: null, newValue: { year, added: result.added }
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: `Could not load holidays: ${err.message}` });
  }
});

// POST /api/holidays  { holiday_date, name }  adds a day by hand 
router.post('/', adminOnly, async (req, res) => {
  try {
    const { holiday_date } = req.body || {};
    const name = String(req.body?.name || '').trim();
    if (!isValidDate(holiday_date)) return res.status(400).json({ error: 'Invalid date' });
    if (!name || name.length > 150) return res.status(400).json({ error: 'Name must be 1-150 characters' });

    const existing = await PublicHoliday.findOne({ where: { holiday_date } });
    if (existing && !existing.excluded) {
      return res.status(400).json({ error: 'This date is already a holiday' });
    }

    let row;
    if (existing) {                       
      const previous = auditValue(existing);
      await existing.update({ excluded: false, name });
      row = existing;
      await writeAuditLog({ req, action: 'UPDATE', tableName: 'public_holidays',
        recordID: row.holidayID, previousValue: previous, newValue: auditValue(row) });
    } else {
      row = await PublicHoliday.create({ holiday_date, name, source: 'manual', excluded: false });
      await writeAuditLog({ req, action: 'CREATE', tableName: 'public_holidays',
        recordID: row.holidayID, previousValue: null, newValue: auditValue(row) });
    }

    await setSessionHolidayFlag(holiday_date, true);
    res.status(201).json(row);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// DELETE /api/holidays/:id  manual days are deleted
router.delete('/:id', adminOnly, async (req, res) => {
  try {
    const row = await PublicHoliday.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    if (row.excluded) return res.status(400).json({ error: 'Already removed' });

    const previous = auditValue(row);
    if (row.source === 'manual') {
      await row.destroy();
      await writeAuditLog({ req, action: 'DELETE', tableName: 'public_holidays',
        recordID: row.holidayID, previousValue: previous, newValue: null });
    } else {
      await row.update({ excluded: true });
      await writeAuditLog({ req, action: 'UPDATE', tableName: 'public_holidays',
        recordID: row.holidayID, previousValue: previous, newValue: auditValue(row) });
    }

    await setSessionHolidayFlag(row.holiday_date, false);
    res.json({ message: 'Removed' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/holidays/:id/restore  brings a removed day back
router.put('/:id/restore', adminOnly, async (req, res) => {
  try {
    const row = await PublicHoliday.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    if (!row.excluded) return res.status(400).json({ error: 'This day is not removed' });

    const previous = auditValue(row);
    await row.update({ excluded: false });
    await writeAuditLog({ req, action: 'UPDATE', tableName: 'public_holidays',
      recordID: row.holidayID, previousValue: previous, newValue: auditValue(row) });

    await setSessionHolidayFlag(row.holiday_date, true);
    res.json(row);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;