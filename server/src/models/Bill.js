const mongoose = require('mongoose');

const billItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productNameSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    categorySnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    varietySnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    unitSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    rateSnapshot: {
      type: Number,
      required: true,
      min: 0,
    },
    rateModeSnapshot: {
      type: String,
      enum: ['packet', 'piece'],
      required: true,
      default: 'packet',
    },
    packetCountPerCartonSnapshot: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    effectivePacketRateSnapshot: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const billCompanySnapshotSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      trim: true,
      default: 'FactoryLedger',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    logoUrl: {
      type: String,
      trim: true,
      default: '',
    },
    footerNote: {
      type: String,
      trim: true,
      default: '',
    },
    billTitle: {
      type: String,
      trim: true,
      default: 'Paper Tea Cup Bill',
    },
    upiId: {
      type: String,
      trim: true,
      default: '',
    },
    bankDetails: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    billNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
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
    companySnapshot: {
      type: billCompanySnapshotSchema,
      default: () => ({}),
    },
    items: {
      type: [billItemSchema],
      required: true,
      validate: {
        validator(items) {
          return items.length > 0;
        },
        message: 'Bill must contain at least one item',
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    discount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    tax: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
    paidAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    dueAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['paid', 'partial', 'unpaid', 'cancelled'],
      required: true,
      default: 'unpaid',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelReason: {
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

module.exports = mongoose.model('Bill', billSchema);
