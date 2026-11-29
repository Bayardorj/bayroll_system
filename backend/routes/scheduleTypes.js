const router = require('express').Router();
const { ScheduleType } = require('../models');
const { adminOnly, authenticate } = require('../middleware/auth')
const { writeAuditLog, changedAuditValues } = require('../services/auditService');

const scheduleTypeAuditValue = (row) => {
    const value = row.toJSON();
    delete value.schedule_typeID;
    return value;
};

// GET all
router.get('/', async (req, res) => {
    try {
        const rows = await ScheduleType.findAll();
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET one
router.get('/:id', async (req, res) => {
    try {
        const row = await ScheduleType.findByPk(req.params.id);
        if(!row) return res.status(404).json({ error: 'Not found' });
        res.json(row);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST create
router.post('/', authenticate, adminOnly ,async (req, res) => {
    try {
        const row = await ScheduleType.create(req.body);
        await writeAuditLog({
            req, action: 'CREATE', tableName: 'schedule_types',
            recordID: row.schedule_typeID, previousValue: null,
            newValue: scheduleTypeAuditValue(row)
        });
        res.status(201).json(row);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// PUT update
router.put('/:id', authenticate, adminOnly ,async (req, res) => {
    try {
        const row = await ScheduleType.findByPk(req.params.id);
        if(!row) return res.status(404).json({ error: 'Not found' });
        const previous = scheduleTypeAuditValue(row);
        await row.update(req.body);
        const changes = changedAuditValues(previous, scheduleTypeAuditValue(row));
        await writeAuditLog({
            req, action: 'UPDATE', tableName: 'schedule_types',
            recordID: row.schedule_typeID, ...changes
        });
        res.json(row);
    } catch (err) {
        res.status(400).json({ error: err.message});
    }
});

//DELETE
router.delete('/:id', authenticate, adminOnly,async (req, res) => {
    try {
        const row = await ScheduleType.findByPk(req.params.id);
        if(!row) return res.status(404).json({ error: 'Not found' });
        const previous = scheduleTypeAuditValue(row);
        await row.destroy();
        await writeAuditLog({
            req, action: 'DELETE', tableName: 'schedule_types',
            recordID: row.schedule_typeID, previousValue: previous, newValue: null
        });
        res.json({ message: 'Deleted successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
