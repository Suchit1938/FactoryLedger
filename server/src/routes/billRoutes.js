const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const { createBill, getBill, listBills } = require('../controllers/billController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listBills);
router.post('/', createBill);
router.get('/:id', getBill);

module.exports = router;
