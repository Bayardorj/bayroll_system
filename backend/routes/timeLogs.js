const router = require('express').Router();
const { TimeLog, Employee, WorkSession } = require('../models');
const { processSegments } = require('../services/importService');
const { Op } = require('sequelize');
const { adminOnly, authenticate } = require('../middleware/auth');
const { writeAuditLog, changedAuditValues } = require('../services/auditService');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const timeLogAuditValue = (row) => {
    const value = row.toJSON();
    delete value.time_logID;
    return value;
};

// GET all with optional date filter
router.get('/', async (req, res) => {
    try {
        const where = {};
        if (req.query.flag) where.flag = req.query.flag;
        if (req.query.readerID) where.readerID = req.query.readerID;
        const rows = await TimeLog.findAll({
            where,
            order: [['check_in', 'DESC']],
            limit: 500
        });
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET one
router.get('/:id', async (req, res) => {
    try {
        const row = await TimeLog.findByPk(req.params.id);
        if(!row) return res.status(404).json({ error: 'Not Found' });
        res.json(row);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT — update time log fields 
router.put('/:id', authenticate, adminOnly,async (req, res) => {
  try {
    const row = await TimeLog.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const previous = timeLogAuditValue(row);
    const { readerID, check_in, check_out, flag } = req.body;

    const newCheckIn  = check_in  ? new Date(check_in)  : row.check_in;
    const newCheckOut = check_out ? new Date(check_out) : row.check_out;

    // Raw hours are always calculated from the two timestamps.
    // If one of them is missing. for example a missing check-out
    // the previous value stays as it was.
    let newRawHours = row.raw_hours;

    if (newCheckIn && newCheckOut) {
      const differenceMs = new Date(newCheckOut) - new Date(newCheckIn);

      if (Number.isNaN(differenceMs)) {
        return res.status(400).json({ error: 'Check In or Check Out is not a valid date' });
      }

      // Equal times are allowed
      if (differenceMs < 0) {
        return res.status(400).json({
          error: 'Check Out cannot be earlier than Check In'
        });
      }

      newRawHours = parseFloat((differenceMs / 3_600_000).toFixed(4));
    }

    await row.update({
      readerID:  readerID  ?? row.readerID,
      check_in:  newCheckIn,
      check_out: newCheckOut,
      raw_hours: newRawHours,
      flag:      flag      ?? row.flag
    });

    const changes = changedAuditValues(previous, timeLogAuditValue(row));
    await writeAuditLog({
      req, action: 'UPDATE', tableName: 'time_logs',
      recordID: row.time_logID, ...changes
    });

    // only if record is valid, it will do process
    let reprocessResult = null;
    if (row.flag === 'valid' || flag === 'valid'){

        const existingSessions = await WorkSession.findAll({
            where: { time_logID: row.time_logID },
            order: [['work_date','ASC']]
        });

        try {
            const sessionCount = await processSegments(row, existingSessions);
            reprocessResult = { sessions: sessionCount };
        } catch (err) {
            reprocessResult = { error: err.message };
        }
    }

    res.json({
        timeLog: row,
        reprocess: reprocessResult
    });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// DELETE 
router.delete('/:id', authenticate, adminOnly,async (req, res) => {
    try {
        const row = await TimeLog.findByPk(req.params.id);
        if (!row) return res.status(404).json({ error: 'Not found' });
        const previous = timeLogAuditValue(row);
        await row.destroy();
        await writeAuditLog({
            req, action: 'DELETE', tableName: 'time_logs',
            recordID: row.time_logID, previousValue: previous, newValue: null
        });
        res.json({ message: 'Deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;