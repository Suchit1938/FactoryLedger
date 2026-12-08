const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const { getSettings, updateSettings } = require('../controllers/settingsController');

const router = express.Router();

router.use(requireAuth);

router.get('/', getSettings);
router.put('/', requireAuth.requireOwner, updateSettings);

module.exports = router;
