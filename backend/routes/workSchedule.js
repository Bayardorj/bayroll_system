const router = require('express').Router();
const { WorkSchedule, ScheduleType } = require('../models');
const { adminOnly, authenticate } = require('../middleware/auth');
const { writeAuditLog, changedAuditValues } = require('../services/auditService');

const workScheduleAuditValue = (row) => {
  const value = row.toJSON();
  delete value.scheduleID;
  return value;
};

router.get('/', async (req, res) => {
  try {
    res.json(await WorkSchedule.findAll({ include: [ScheduleType] }));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const row = await WorkSchedule.findByPk(req.params.id, { include: [ScheduleType] });
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(row);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', authenticate, adminOnly,async (req, res) => {
  try {
    const row = await WorkSchedule.create(req.body);
    await writeAuditLog({
      req, action: 'CREATE', tableName: 'work_schedule',
      recordID: row.scheduleID, previousValue: null, newValue: workScheduleAuditValue(row)
    });
    res.status(201).json(row);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

router.put('/:id', authenticate, adminOnly,async (req, res) => {
  try {
    const row = await WorkSchedule.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const previous = workScheduleAuditValue(row);
    await row.update(req.body);
    const changes = changedAuditValues(previous, workScheduleAuditValue(row));
    await writeAuditLog({
      req, action: 'UPDATE', tableName: 'work_schedule',
      recordID: row.scheduleID, ...changes
    });
    res.json(row);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

router.delete('/:id', authenticate, adminOnly,async (req, res) => {
  try {
    const row = await WorkSchedule.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const previous = workScheduleAuditValue(row);
    await row.destroy();
    await writeAuditLog({
      req, action: 'DELETE', tableName: 'work_schedule',
      recordID: row.scheduleID, previousValue: previous, newValue: null
    });
    res.json({ message: 'Deleted successfully' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;