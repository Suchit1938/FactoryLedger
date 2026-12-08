const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const { createStaff, listStaff, updateStaff } = require('../controllers/staffController');

const router = express.Router();

router.use(requireAuth, requireAuth.requireOwner);

router.get('/', listStaff);
router.post('/', createStaff);
router.patch('/:id', updateStaff);

module.exports = router;
