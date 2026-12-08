const mongoose = require('mongoose');

const supplierPaymentAllocationSchema = new mongoose.Schema(
  {
    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      required: true,
    },
    purchaseNumberSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
  },
  { _id: false }
);

const supplierPaymentSchema = new mongoose.Schema(
  {
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
    },
    supplierNameSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    supplierPhoneSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    discountAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    method: {
      type: String,
      enum: ['cash', 'upi', 'bank', 'cheque', 'other'],
      required: true,
      default: 'cash',
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    allocations: {
      type: [supplierPaymentAllocationSchema],
      default: [],
    },
    unallocatedAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['active', 'reversed'],
      required: true,
      default: 'active',
    },
    reversedAt: {
      type: Date,
      default: null,
    },
    reverseReason: {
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

module.exports = mongoose.model('SupplierPayment', supplierPaymentSchema);
