const mongoose = require('mongoose');

const rateModes = ['packet', 'piece'];

function toTitleCase(value) {
  return String(value || '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      default: 'Paper Tea Cup',
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    variety: {
      type: String,
      required: true,
      trim: true,
    },
    packagingSize: {
      type: String,
      required: true,
      trim: true,
    },
    unitLabel: {
      type: String,
      default: 'pack',
      trim: true,
    },
    packetCountPerCarton: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    rateMode: {
      type: String,
      enum: rateModes,
      required: true,
      default: 'packet',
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
  { category: 1, variety: 1, packagingSize: 1, packetCountPerCarton: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

productSchema.virtual('displayName').get(function displayName() {
  const categoryLabel = toTitleCase(this.category);
  return `${this.name} ${categoryLabel} ${this.variety}ml - ${this.packagingSize} cups/packet - ${this.packetCountPerCarton} packets/carton`;
});

productSchema.set('toJSON', { virtuals: true });

module.exports = {
  Product: mongoose.model('Product', productSchema),
  rateModes,
};
