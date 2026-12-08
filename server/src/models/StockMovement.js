const mongoose = require('mongoose');

const movementTypes = ['in', 'out', 'transfer'];
const movementReasons = ['purchase', 'sale', 'return', 'wastage', 'adjustment', 'transfer'];

const stockMovementSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    type: {
      type: String,
      enum: movementTypes,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },
    previousStock: {
      type: Number,
      required: true,
      min: 0,
    },
    newStock: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      enum: movementReasons,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      default: null,
    },
    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      default: null,
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null,
    },
    partyName: {
      type: String,
      trim: true,
      default: '',
    },
    buyingRate: {
      type: Number,
      min: 0,
      default: null,
    },
    buyingRateMode: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      default: 'Main Godown',
    },
    toLocation: {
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

module.exports = {
  StockMovement: mongoose.model('StockMovement', stockMovementSchema),
  movementReasons,
};
