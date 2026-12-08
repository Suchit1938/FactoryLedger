const mongoose = require('mongoose');

const expenseCategories = [
  'warehouse_rent',
  'electricity',
  'wages',
  'transport',
  'packaging',
  'maintenance',
  'other',
];

const expenseMethods = ['cash', 'upi', 'bank', 'cheque', 'other'];

const expenseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: expenseCategories,
      required: true,
      default: 'other',
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    method: {
      type: String,
      enum: expenseMethods,
      required: true,
      default: 'cash',
    },
    expenseDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    rentMonth: {
      type: String,
      trim: true,
      default: '',
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

expenseSchema.index({ expenseDate: -1, createdAt: -1 });
expenseSchema.index({ category: 1, rentMonth: 1 });

module.exports = {
  Expense: mongoose.model('Expense', expenseSchema),
  expenseCategories,
  expenseMethods,
};
