const mongoose = require('mongoose');

const buyingRateModes = ['carton', 'piece', 'packet'];

const supplierBuyingRateSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productNameSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    rate: {
      type: Number,
      required: true,
      min: 0,
    },
    rateMode: {
      type: String,
      enum: buyingRateModes,
      required: true,
      default: 'carton',
    },
  },
  { _id: false }
);

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    openingDue: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentDue: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    buyingRates: {
      type: [supplierBuyingRateSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

supplierSchema.index({ name: 1 });
supplierSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $gt: '' } } }
);

module.exports = {
  Supplier: mongoose.model('Supplier', supplierSchema),
  buyingRateModes,
};
