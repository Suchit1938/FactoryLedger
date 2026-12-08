const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const {
  createExpense,
  deleteExpense,
  listExpenses,
  logMonthlyWarehouseRent,
} = require('../controllers/expenseController');

const router = express.Router();

router.use(requireAuth, requireAuth.requireOwner);

router.get('/', listExpenses);
router.post('/', createExpense);
router.post('/log-monthly-rent', logMonthlyWarehouseRent);
router.delete('/:id', deleteExpense);

module.exports = router;
