const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  cancelPurchase,
  createPurchase,
  getPurchase,
  listPurchases,
} = require('../controllers/purchaseController');

const router = express.Router();

router.use(requireAuth, requireAuth.requireOwner);

router.get('/', listPurchases);
router.post('/', createPurchase);
router.get('/:id', getPurchase);
router.patch('/:id/cancel', cancelPurchase);

module.exports = router;
