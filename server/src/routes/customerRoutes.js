const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  createCustomer,
  deactivateCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
} = require('../controllers/customerController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listCustomers);
router.post('/', createCustomer);
router.get('/:id', getCustomer);
router.put('/:id', updateCustomer);
router.patch('/:id/deactivate', deactivateCustomer);

module.exports = router;
