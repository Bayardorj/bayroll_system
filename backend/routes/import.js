const router = require('express').Router();
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });
const { processImport } = require('../services/importService');
const { ImportLog } = require('../models');

router.post('/', upload.single('file'), async (req, res) => {
    try {
        if(!req.file) return res.status(400).json({ error: 'No file uploaded '});
        const result = await processImport(req.file.buffer);

        // It will store the file's data into import_logs table
        await ImportLog.create({
          filename:       req.file.originalname,
          importedBy:     req.user?.userID   || null,
          importedByName: req.user?.username || 'system',
          totalRows:      result.imported,
          validRows:      result.imported - result.skipped,
          flaggedRows:    result.skipped,
          sessionCount:   result.sessions,
          errorCount:     result.errors.length
        });
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;