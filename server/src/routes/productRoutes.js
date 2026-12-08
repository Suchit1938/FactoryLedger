const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  adjustProductStock,
  bulkStockInProducts,
  createProduct,
  deactivateProduct,
  getProduct,
  listProducts,
  physicalStockCount,
  stockInProduct,
  transferProductStock,
  updateProduct,
} = require('../controllers/productController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listProducts);
router.post('/', requireAuth.requireOwner, createProduct);
router.post('/bulk-stock-in', bulkStockInProducts);
router.post('/physical-count', physicalStockCount);
router.get('/:id', getProduct);
router.put('/:id', requireAuth.requireOwner, updateProduct);
router.post('/:id/transfer', transferProductStock);
router.patch('/:id/stock-adjust', requireAuth.requireOwner, adjustProductStock);
router.patch('/:id/stock-in', stockInProduct);
router.patch('/:id/deactivate', requireAuth.requireOwner, deactivateProduct);

module.exports = router;
