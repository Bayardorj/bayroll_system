const router = require('express').Router();
const { SalaryRule, ScheduleType } = require('../models');
const { adminOnly, authenticate } = require('../middleware/auth');
const { writeAuditLog, changedAuditValues } = require('../services/auditService');

const salaryRuleAuditValue = (row) => {
  const value = row.toJSON();
  delete value.ruleID;
  return value;
};

router.get('/', async (req, res) => {
  try {
    res.json(await SalaryRule.findAll({ include: [ScheduleType] }));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const row = await SalaryRule.findByPk(req.params.id, { include: [ScheduleType] });
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(row);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', authenticate, adminOnly,async (req, res) => {
  try {
    const row = await SalaryRule.create(req.body);
    await writeAuditLog({
      req, action: 'CREATE', tableName: 'salary_rules',
      recordID: row.ruleID, previousValue: null, newValue: salaryRuleAuditValue(row)
    });
    res.status(201).json(row);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

router.put('/:id', authenticate, adminOnly,async (req, res) => {
  try {
    const row = await SalaryRule.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const previous = salaryRuleAuditValue(row);
    await row.update(req.body);
    const changes = changedAuditValues(previous, salaryRuleAuditValue(row));
    await writeAuditLog({
      req, action: 'UPDATE', tableName: 'salary_rules',
      recordID: row.ruleID, ...changes
    });
    res.json(row);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

router.delete('/:id', authenticate, adminOnly,async (req, res) => {
  try {
    const row = await SalaryRule.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    const previous = salaryRuleAuditValue(row);
    await row.destroy();
    await writeAuditLog({
      req, action: 'DELETE', tableName: 'salary_rules',
      recordID: row.ruleID, previousValue: previous, newValue: null
    });
    res.json({ message: 'Deleted successfully' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;