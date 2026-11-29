const router = require('express').Router();
const { AuditLog } = require('../models');
const { Op } = require('sequelize');

// GET all audit logs with optional filters
router.get('/', async (req, res) => {
  try {
    const where = {};

    if (req.query.tableName)
      where.tableName = req.query.tableName;

    if (req.query.action)
      where.action = req.query.action;

    if (req.query.username)
      where.username = { [Op.like]: `%${req.query.username}%` };

    if (req.query.from && req.query.to) {
      where.changedAt = {
        [Op.between]: [
          new Date(req.query.from),
          new Date(req.query.to)
        ]
      };
    }

    const logs = await AuditLog.findAll({
      where,
      order: [['changedAt', 'DESC']],
      limit: parseInt(req.query.limit) || 100
    });

    res.json(logs);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET recent logs for dashboard widget
router.get('/recent', async (req, res) => {
  try {
    const logs = await AuditLog.findAll({
      order: [['changedAt', 'DESC']],
      limit: 5
    });
    res.json(logs);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;