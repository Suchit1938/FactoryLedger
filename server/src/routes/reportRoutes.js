const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  getCustomerDuesReport,
  getDashboard,
  getLowStockReport,
  getProductSalesReport,
  getSalesReport,
  getStockMovementsReport,
} = require('../controllers/reportController');

const router = express.Router();

router.use(requireAuth);

router.get('/dashboard', getDashboard);
router.get('/sales', getSalesReport);
router.get('/customer-dues', getCustomerDuesReport);
router.get('/stock-movements', getStockMovementsReport);
router.get('/low-stock', getLowStockReport);
router.get('/product-sales', getProductSalesReport);

module.exports = router;
