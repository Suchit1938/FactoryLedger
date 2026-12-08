const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const { createPayment, listDues, listPayments, reversePayment } = require('../controllers/paymentController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listPayments);
router.post('/', createPayment);
router.patch('/:id/reverse', reversePayment);
router.get('/dues', listDues);

module.exports = router;
