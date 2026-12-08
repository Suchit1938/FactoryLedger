const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  createSupplierPayment,
  listSupplierDues,
  listSupplierPayments,
  reverseSupplierPayment,
} = require('../controllers/supplierPaymentController');

const router = express.Router();

router.use(requireAuth, requireAuth.requireOwner);

router.get('/', listSupplierPayments);
router.post('/', createSupplierPayment);
router.patch('/:id/reverse', reverseSupplierPayment);
router.get('/dues', listSupplierDues);

module.exports = router;
