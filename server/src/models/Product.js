const mongoose = require('mongoose');
const { formatProductDisplayName } = require('../utils/productDisplay');

const rateModes = ['packet', 'piece'];

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    variety: {
      type: String,
      trim: true,
      default: '',
    },
    packagingSize: {
      type: String,
      trim: true,
      default: '',
    },
    unitLabel: {
      type: String,
      default: 'pack',
      trim: true,
    },
    packetCountPerCarton: {
      type: Number,
      default: 1,
      min: 1,
    },
    rateMode: {
      type: String,
      enum: rateModes,
      required: true,
      default: 'piece',
    },
    rate: {
      type: Number,
      required: true,
      min: 0,
    },
    currentStock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    locationStocks: {
      type: [
        {
          location: {
            type: String,
            required: true,
            trim: true,
          },
          quantity: {
            type: Number,
            required: true,
            default: 0,
            min: 0,
          },
        },
      ],
      default: [],
    },
    lowStockThreshold: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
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

productSchema.index(
  { name: 1, category: 1, variety: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

productSchema.virtual('displayName').get(function displayName() {
  return formatProductDisplayName(this);
});

productSchema.set('toJSON', { virtuals: true });

module.exports = {
  Product: mongoose.model('Product', productSchema),
  rateModes,
};
