const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  getCustomerDuesReport,
  getDailyRegister,
  getDashboard,
  getExpensesReport,
  getLowStockReport,
  getProductSalesReport,
  getProfitReport,
  getPurchasesReport,
  getSalesReport,
  getStockMovementsReport,
  getSupplierDuesReport,
} = require('../controllers/reportController');

const router = express.Router();

router.use(requireAuth);

router.get('/dashboard', getDashboard);
router.get('/daily-register', getDailyRegister);
router.get('/sales', getSalesReport);
router.get('/purchases', requireAuth.requireOwner, getPurchasesReport);
router.get('/customer-dues', getCustomerDuesReport);
router.get('/supplier-dues', requireAuth.requireOwner, getSupplierDuesReport);
router.get('/profit', requireAuth.requireOwner, getProfitReport);
router.get('/expenses', requireAuth.requireOwner, getExpensesReport);
router.get('/stock-movements', getStockMovementsReport);
router.get('/low-stock', getLowStockReport);
router.get('/product-sales', getProductSalesReport);

module.exports = router;
