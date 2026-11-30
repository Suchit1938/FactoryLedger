const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  cancelBill,
  createBill,
  getBill,
  getCustomerLastRates,
  listBills,
} = require('../controllers/billController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listBills);
router.get('/customer-last-rates', getCustomerLastRates);
router.post('/', createBill);
router.get('/:id', getBill);
router.patch('/:id/cancel', cancelBill);

module.exports = router;
