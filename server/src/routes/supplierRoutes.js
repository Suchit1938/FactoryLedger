const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  createSupplier,
  deactivateSupplier,
  getSupplier,
  listSuppliers,
  updateSupplier,
} = require('../controllers/supplierController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listSuppliers);
router.post('/', createSupplier);
router.get('/:id', getSupplier);
router.put('/:id', updateSupplier);
router.patch('/:id/deactivate', deactivateSupplier);

module.exports = router;
