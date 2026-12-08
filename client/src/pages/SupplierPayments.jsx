import React from 'react';
import { purchaseApi, supplierApi, supplierPaymentApi } from '../services/api';
import PartyPaymentsView from '../components/PartyPaymentsView.jsx';

const supplierPaymentsConfig = {
  idPrefix: 'supplier-payment',
  eyebrow: 'Supplier Payments',
  title: 'Record money paid to suppliers',
  formHeading: 'Pay supplier',
  dueBadgePrefix: 'Payable',
  selectPrompt: 'Select supplier',
  partyField: 'supplier',
  partyLabel: 'Supplier / Party',
  partyPlaceholder: 'Select the supplier',
  selectPartyError: 'Select a supplier before saving payment',
  docField: 'purchase',
  docLabel: 'Apply to purchase',
  docPlaceholder: 'Auto-apply (Opening due first)',
  summaryDueLabel: 'Supplier payable',
  summaryDocDueLabel: 'Selected purchase due',
  savedReceiptHeading: 'Saved voucher',
  printToast: 'Opening print dialog for this voucher.',
  receiptAriaLabel: 'Printable supplier payment receipt',
  receiptSubtitle: 'Supplier Payment Voucher',
  receiptPartyNameField: 'supplierNameSnapshot',
  receiptPartyPhoneField: 'supplierPhoneSnapshot',
  receiptAmountLabel: 'Amount paid',
  receiptRemainingLabel: 'Remaining payable',
  allocationDocField: 'purchaseNumberSnapshot',
  recentHeading: 'Recent supplier payments',
  searchPlaceholder: 'Search supplier or purchase number',
  loadingText: 'Loading supplier payments...',
  emptyTitle: 'No supplier payments yet',
  emptySearchText: 'Try a different supplier or purchase number.',
  emptyDefaultText: 'Supplier payments will appear here after saving.',
  tablePartyColumn: 'Supplier',
  loadError: 'Unable to load supplier payments',
  loadDocsError: 'Unable to load supplier purchases',
  saveSuccess: 'Supplier payment saved and dues updated.',
  saveError: 'Unable to save supplier payment',
  formatPartyOption: (supplier, money) =>
    `${supplier.name}${supplier.currentDue > 0 ? ` (Due: ${money(supplier.currentDue)})` : ''}`,
  formatDocOption: (purchase, money) => `${purchase.purchaseNumber} (Due: ${money(purchase.dueAmount)})`,
  listParties: async () => (await supplierApi.list({ status: 'active' })).suppliers,
  listPayments: async (params) => (await supplierPaymentApi.list(params)).payments,
  listDueDocs: async (supplierId) => (await purchaseApi.list({ supplier: supplierId, status: 'due' })).purchases,
  getDoc: async (purchaseId) => (await purchaseApi.get(purchaseId)).purchase,
  docModalType: 'purchase',
  createPayment: (payload) => supplierPaymentApi.create(payload),
  reversePayment: (id, payload) => supplierPaymentApi.reverse(id, payload),
};

function SupplierPayments() {
  return <PartyPaymentsView config={supplierPaymentsConfig} />;
}

export default SupplierPayments;
