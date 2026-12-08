const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  cancelBill,
  createBill,
  getBill,
  getCustomerLastRates,
  getWhatsAppStatus,
  listBills,
  sendBillWhatsApp,
} = require('../controllers/billController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listBills);
router.get('/whatsapp-status', getWhatsAppStatus);
router.get('/customer-last-rates', getCustomerLastRates);
router.post('/', createBill);
router.get('/:id', getBill);
router.post('/:id/send-whatsapp', sendBillWhatsApp);
router.patch('/:id/cancel', requireAuth.requireOwner, cancelBill);

module.exports = router;
