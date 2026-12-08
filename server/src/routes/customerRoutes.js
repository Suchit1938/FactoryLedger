const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  createCustomer,
  deactivateCustomer,
  getCustomer,
  getCustomerStatement,
  listCustomers,
  updateCustomer,
  updateCustomerFollowUp,
} = require('../controllers/customerController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listCustomers);
router.post('/', createCustomer);
router.get('/:id/statement', getCustomerStatement);
router.get('/:id', getCustomer);
router.put('/:id', updateCustomer);
router.patch('/:id/follow-up', updateCustomerFollowUp);
router.patch('/:id/deactivate', requireAuth.requireOwner, deactivateCustomer);

module.exports = router;
