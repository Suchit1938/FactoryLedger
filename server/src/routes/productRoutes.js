const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  adjustProductStock,
  bulkStockInProducts,
  createProduct,
  deactivateProduct,
  getProduct,
  listProducts,
  stockInProduct,
  updateProduct,
} = require('../controllers/productController');

const router = express.Router();

router.use(requireAuth);

router.get('/', listProducts);
router.post('/', createProduct);
router.post('/bulk-stock-in', bulkStockInProducts);
router.get('/:id', getProduct);
router.put('/:id', updateProduct);
router.patch('/:id/stock-adjust', adjustProductStock);
router.patch('/:id/stock-in', stockInProduct);
router.patch('/:id/deactivate', deactivateProduct);

module.exports = router;
