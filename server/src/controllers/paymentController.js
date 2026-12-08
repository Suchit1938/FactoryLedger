const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const Payment = require('../models/Payment');
const {
  createPartyPayment,
  listPartyDues,
  listPartyPayments,
  reversePartyPayment,
} = require('../services/partyPaymentService');

const customerPaymentConfig = {
  PartyModel: Customer,
  DocModel: Bill,
  PaymentModel: Payment,
  partyField: 'customer',
  partyTitle: 'Customer',
  partyLower: 'customer',
  partyPlural: 'customers',
  partyNameSnapshotField: 'customerNameSnapshot',
  partyPhoneSnapshotField: 'customerPhoneSnapshot',
  docField: 'bill',
  docTitle: 'Bill',
  docLower: 'bill',
  docNumberField: 'billNumber',
  allocationDocNumberField: 'billNumberSnapshot',
  unpaidCountField: 'unpaidBills',
  oldestDocNumberField: 'oldestBillNumber',
};

module.exports = {
  listPayments: (req, res, next) => listPartyPayments(customerPaymentConfig, req, res, next),
  createPayment: (req, res, next) => createPartyPayment(customerPaymentConfig, req, res, next),
  reversePayment: (req, res, next) => reversePartyPayment(customerPaymentConfig, req, res, next),
  listDues: (req, res, next) => listPartyDues(customerPaymentConfig, req, res, next),
};
