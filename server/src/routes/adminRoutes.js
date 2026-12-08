const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const { exportBackup, listAuditLogs } = require('../controllers/adminController');

const router = express.Router();

router.use(requireAuth, requireAuth.requireOwner);

router.get('/audit-logs', listAuditLogs);
router.get('/backup', exportBackup);

module.exports = router;
