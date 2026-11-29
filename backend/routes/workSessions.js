const router = require('express').Router();
const { WorkSession, Employee, WorkSchedule } = require('../models');
const { adminOnly, authenticate } = require('../middleware/auth');
const { writeAuditLog, changedAuditValues } = require('../services/auditService');

const workSessionAuditValue = (row) => {
    const value = row.toJSON();
    delete value.sessionID;
    return value;
};

router.get('/', async (req, res) => {
    try {
        const where = {};
        if (req.query.employeeID) where.employeeID = req.query.employeeID;
        if (req.query.work_date) where.work_date = req.query.work_date;
        const rows = await WorkSession.findAll({
            where,
            include: [Employee, WorkSchedule],
            order: [['work_date', 'DESC']],
            limit: 500
        });
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const row = await WorkSession.findByPk(req.params.id, { include: [Employee, WorkSchedule] });
        if (!row) return res.status(404).json({ error: 'Not found'});
        res.json(row);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/:id', authenticate, adminOnly,async (req, res) => {
    try {
        const row = await WorkSession.findByPk(req.params.id);
        if (!row) return res.status(404).json({ error: 'Not found' });
        const previous = workSessionAuditValue(row);
        await row.update(req.body);
        const changes = changedAuditValues(previous, workSessionAuditValue(row));
        await writeAuditLog({
            req, action: 'UPDATE', tableName: 'work_sessions',
            recordID: row.sessionID, ...changes
        });
        res.json(row);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.delete('/:id', authenticate, adminOnly,async (req, res) => {
    try {
        const row = await WorkSession.findByPk(req.params.id);
        if (!row) return res.status(404).json({ error: 'Not found' });
        const previous = workSessionAuditValue(row);
        await row.destroy();
        await writeAuditLog({
            req, action: 'DELETE', tableName: 'work_sessions',
            recordID: row.sessionID, previousValue: previous, newValue: null
        });
        res.json({ message: 'Deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;