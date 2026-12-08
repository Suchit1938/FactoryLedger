const Purchase = require('../models/Purchase');
const { Supplier } = require('../models/Supplier');
const SupplierPayment = require('../models/SupplierPayment');
const {
  createPartyPayment,
  listPartyDues,
  listPartyPayments,
  reversePartyPayment,
} = require('../services/partyPaymentService');

const supplierPaymentConfig = {
  PartyModel: Supplier,
  DocModel: Purchase,
  PaymentModel: SupplierPayment,
  partyField: 'supplier',
  partyTitle: 'Supplier',
  partyLower: 'supplier',
  partyPlural: 'suppliers',
  partyNameSnapshotField: 'supplierNameSnapshot',
  partyPhoneSnapshotField: 'supplierPhoneSnapshot',
  docField: 'purchase',
  docTitle: 'Purchase',
  docLower: 'purchase',
  docNumberField: 'purchaseNumber',
  allocationDocNumberField: 'purchaseNumberSnapshot',
  unpaidCountField: 'unpaidPurchases',
  oldestDocNumberField: 'oldestPurchaseNumber',
};

module.exports = {
  listSupplierPayments: (req, res, next) => listPartyPayments(supplierPaymentConfig, req, res, next),
  createSupplierPayment: (req, res, next) => createPartyPayment(supplierPaymentConfig, req, res, next),
  reverseSupplierPayment: (req, res, next) => reversePartyPayment(supplierPaymentConfig, req, res, next),
  listSupplierDues: (req, res, next) => listPartyDues(supplierPaymentConfig, req, res, next),
};
