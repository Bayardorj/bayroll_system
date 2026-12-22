const router = require('express').Router();
const { Op }  = require('sequelize');
const { adminOnly } = require('../middleware/auth');
const dayjs   = require('dayjs');
const utc     = require('dayjs/plugin/utc');
dayjs.extend(utc);

const { Employee, TimeLog, WorkSession, AuditLog, ImportLog } = require('../models');

// Stat cards 
router.get('/stats', async (req, res) => {
  try {
    const [ activeEmployees, totalImports, totalSessions, flaggedRecords
    ] = await Promise.all([
      Employee.count({ where: { status: 'active' } }),
      ImportLog.count(),
      WorkSession.count(),
      TimeLog.count({ where: { flag: { [Op.ne]: 'valid' } } })
    ]);

    res.json({ activeEmployees, totalImports, totalSessions, flaggedRecords });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Flag distribution 
router.get('/flag-distribution', async (req, res) => {
  try {
    const flags = ['valid', 'zero_duration', 'missing_checkout', 'long_shift', 'flagged'];

    const counts = await Promise.all(
      flags.map(flag => TimeLog.count({ where: { flag } }))
    );

    const total = counts.reduce((a, b) => a + b, 0);

    const data = flags.map((flag, i) => ({
      flag,
      count:      counts[i],
      percentage: total > 0
        ? parseFloat(((counts[i] / total) * 100).toFixed(1))
        : 0
    }));

    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Registered vs unregistered workers 
router.get('/worker-registration', async (req, res) => {
  try {
    // Get all unique readerIDs from time_logs
    const timeLogs = await TimeLog.findAll({
      attributes: ['readerID'],
      group: ['readerID']
    });

    const readerIDs = timeLogs.map(t => t.readerID);

    // it gets all registered readerIDs from employees
    const employees = await Employee.findAll({
      attributes: ['readerID']
    });
    const registeredIDs = new Set(employees.map(e => e.readerID));

    const registered  = readerIDs.filter(id => registeredIDs.has(id)).length;
    const unregistered = readerIDs.filter(id => !registeredIDs.has(id)).length;
    const total  = readerIDs.length;

    res.json({
      registered,
      unregistered,
      registeredPct:   total > 0
        ? parseFloat(((registered   / total) * 100).toFixed(1)) : 0,
      unregisteredPct: total > 0
        ? parseFloat(((unregistered / total) * 100).toFixed(1)) : 0
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Hours breakdown 
router.get('/hours-breakdown', async (req, res) => {
  try {
    // Default to current month
    const from = req.query.from ||
      dayjs.utc().startOf('month').format('YYYY-MM-DD');
    const to   = req.query.to   ||
      dayjs.utc().endOf('month').format('YYYY-MM-DD');

    const sessions = await WorkSession.findAll({
      where: {
        work_date: { [Op.between]: [from, to] }
      },
      attributes: [
        'regular_hours', 'overtime_hours',
        'weekly_ot_hours', 'night_hours'
      ]
    });

    let regular  = 0;
    let overtime = 0;
    let night    = 0;

    sessions.forEach(s => {
      regular  += parseFloat(s.regular_hours)   || 0;
      overtime += (parseFloat(s.overtime_hours)  || 0)
                + (parseFloat(s.weekly_ot_hours) || 0);
      night    += parseFloat(s.night_hours)     || 0;
    });

    // Round to 4 decimal places
    regular  = parseFloat(regular.toFixed(4));
    overtime = parseFloat(overtime.toFixed(4));
    night    = parseFloat(night.toFixed(4));
    const total = parseFloat((regular + overtime + night).toFixed(4));

    res.json({ regular, overtime, night, total, from, to });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Import history
const import_page_size = 10;
router.get('/import-history', adminOnly, async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const { rows, count } = await ImportLog.findAndCountAll({
      order: [['importedAt', 'DESC'], ['importID', 'DESC']],
      limit: import_page_size,
      offset: (page - 1) * import_page_size
    });
    res.json({ rows, total: count, page, pageSize: import_page_size });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Recent audit activity 
router.get('/recent-activity', adminOnly, async (req, res) => {
  try {
    const logs = await AuditLog.findAll({
      order: [['changedAt', 'DESC']],
      limit: 10
    });
    res.json(logs);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;