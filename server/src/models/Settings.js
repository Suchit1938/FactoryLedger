const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: true,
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
      default: 'Thank you for your business.',
    },
    defaultTax: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    defaultDiscount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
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
    monthlyWarehouseRent: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    openingCashBalance: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    openingBankBalance: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    warehouseLocations: {
      type: [String],
      default: () => ['Main Godown'],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
