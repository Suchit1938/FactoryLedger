const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  createSupplier,
  deactivateSupplier,
  getSupplier,
  getSupplierStatement,
  listSuppliers,
  updateSupplier,
} = require('../controllers/supplierController');

const router = express.Router();

router.use(requireAuth, requireAuth.requireOwner);

router.get('/', listSuppliers);
router.post('/', createSupplier);
router.get('/:id/statement', getSupplierStatement);
router.get('/:id', getSupplier);
router.put('/:id', updateSupplier);
router.patch('/:id/deactivate', deactivateSupplier);

module.exports = router;
