const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  createSupplierPayment,
  listSupplierDues,
  listSupplierPayments,
} = require('../controllers/supplierPaymentController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listSupplierPayments);
router.post('/', createSupplierPayment);
router.get('/dues', listSupplierDues);

module.exports = router;
