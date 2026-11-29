const router = require('express').Router();
const { Op } = require('sequelize');
const { ViewTemplate, UserLastTemplate, User } = require('../models');
const { catalog, validateConfig } = require('../config/viewCatalog');

const canSee = (template, user) => template.isShared || template.ownerID === user.userID;
const canManage = (template, user) => template.isShared
  ? user.role === 'admin'
  : template.ownerID === user.userID;

const withOwner = [{ model: User, attributes: ['username'] }];

function present(template, user) {
  const { config, warnings } = validateConfig(template.source, template.config);
  return {
    templateID: template.templateID,
    name: template.name,
    source: template.source,
    isShared: !!template.isShared,
    ownerName: template.User?.username || null,
    canEdit: canManage(template, user), config, warnings
  };
}

// it will remember the last template that the user used
async function rememberAsLast(user, template) {
  await UserLastTemplate.upsert({
    userID: user.userID,
    source: template.source,
    templateID: template.templateID
  });
}

const sendError = (res, err) => {
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({
      error: 'A template with this name already exists for this data source'
    });
  }
  res.status(400).json({ error: err.message });
};

// it will retrieve the user's own personal templates and all shared ones,
// plus the template the user used last
router.get('/', async (req, res) => {
  try {
    const { source } = req.query;
    if (!catalog[source]) {
      return res.status(400).json({ error: 'Unknown data source' });
    }

    const templates = await ViewTemplate.findAll({
      where: {
        source,
        [Op.or]: [{ ownerID: req.user.userID }, { isShared: true }]
      },
      include: withOwner,
      order: [['isShared', 'DESC'], ['name', 'ASC']]
    });

    const last = await UserLastTemplate.findOne({
      where: { userID: req.user.userID, source }
    });

    res.json({
      templates:      templates.map(template => present(template, req.user)),
      lastTemplateID: last ? last.templateID : null
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// set or clear the last used template.
router.put('/last', async (req, res) => {
  try {
    const { source, templateID } = req.body;
    if (!catalog[source]) {
      return res.status(400).json({ error: 'Unknown data source' });
    }

    if (templateID === null || templateID === undefined) {
      await UserLastTemplate.destroy({
        where: { userID: req.user.userID, source }
      });
      return res.json({ lastTemplateID: null });
    }

    const template = await ViewTemplate.findByPk(templateID);
    if (!template || template.source !== source || !canSee(template, req.user)) {
      return res.status(404).json({ error: 'Template not found' });
    }

    await rememberAsLast(req.user, template);
    res.json({ lastTemplateID: template.templateID });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// CREATE
router.post('/', async (req, res) => {
  try {
    const { name, source, isShared = false, config } = req.body;

    if (!catalog[source]) {
      return res.status(400).json({ error: 'Unknown data source' });
    }
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }
    if (isShared && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only an admin can create shared templates' });
    }

    // Strict check: an invalid configuration is rejected, not saved
    const { config: cleanConfig } = validateConfig(source, config, { strict: true });

    const template = await ViewTemplate.create({
      name:     String(name).trim().slice(0, 100), source,
      ownerID:  req.user.userID,
      isShared: !!isShared,
      config:   cleanConfig
    });

    // The new template becomes the one the user sees next time
    await rememberAsLast(req.user, template);

    const full = await ViewTemplate.findByPk(template.templateID, { include: withOwner });
    res.status(201).json(present(full, req.user));
  } catch (err) { sendError(res, err); }
});

// UPDATE 
router.put('/:id', async (req, res) => {
  try {
    const template = await ViewTemplate.findByPk(req.params.id);

    // Someone else's personal template looks like it does not exist
    if (!template || !canSee(template, req.user)) {
      return res.status(404).json({ error: 'Template not found' });
    }
    if (!canManage(template, req.user)) {
      return res.status(403).json({ error: 'Only an admin can change shared templates' });
    }
    const updates = {};

    if (req.body.name !== undefined) {
      if (!String(req.body.name).trim()) {
        return res.status(400).json({ error: 'Name is required' });
      }
      updates.name = String(req.body.name).trim().slice(0, 100);
    }

    if (req.body.config !== undefined) {
      updates.config = validateConfig(
        template.source, req.body.config, { strict: true }
      ).config;
    }

    await template.update(updates);

    const full = await ViewTemplate.findByPk(template.templateID, { include: withOwner });
    res.json(present(full, req.user));
  } catch (err) { sendError(res, err); }
});

// DELETE
router.delete('/:id', async (req, res) => {
  try {
    const template = await ViewTemplate.findByPk(req.params.id);

    if (!template || !canSee(template, req.user)) {
      return res.status(404).json({ error: 'Template not found' });
    }
    if (!canManage(template, req.user)) {
      return res.status(403).json({ error: 'Only an admin can delete shared templates' });
    }

    await template.destroy();
    res.json({ message: 'Deleted successfully' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// user can copy the public templates
router.post('/:id/copy', async (req, res) => {
  try {
    const original = await ViewTemplate.findByPk(req.params.id);
    if (!original || !canSee(original, req.user)) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const copyName = (req.body?.name && String(req.body.name).trim())
      || `${original.name} (copy)`;

    const copy = await ViewTemplate.create({
      name: copyName.slice(0, 100),
      source: original.source,
      ownerID: req.user.userID,
      isShared: false,
      config: original.config
    });

    // The copy becomes the one the user sees next time
    await rememberAsLast(req.user, copy);

    const full = await ViewTemplate.findByPk(copy.templateID, { include: withOwner });
    res.status(201).json(present(full, req.user));
  } catch (err) { sendError(res, err); }
});

module.exports = router;