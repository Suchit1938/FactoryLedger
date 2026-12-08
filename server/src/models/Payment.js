const mongoose = require('mongoose');

const paymentAllocationSchema = new mongoose.Schema(
  {
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      required: true,
    },
    billNumberSnapshot: {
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

const paymentSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },
    customerNameSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    customerPhoneSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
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
      type: [paymentAllocationSchema],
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

module.exports = mongoose.model('Payment', paymentSchema);
