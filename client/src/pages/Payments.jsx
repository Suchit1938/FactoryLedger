import React from 'react';
import { billApi, customerApi, paymentApi } from '../services/api';
import PartyPaymentsView from '../components/PartyPaymentsView.jsx';

const customerPaymentsConfig = {
  idPrefix: 'payment',
  eyebrow: 'Payments',
  title: 'Record money received',
  formHeading: 'New payment',
  dueBadgePrefix: 'Due',
  selectPrompt: 'Select customer',
  partyField: 'customer',
  partyLabel: 'Customer',
  partyPlaceholder: 'Select the customer',
  selectPartyError: 'Select a customer before saving payment',
  docField: 'bill',
  docLabel: 'Apply to bill',
  docPlaceholder: 'Select how to apply payment',
  summaryDueLabel: 'Customer due',
  summaryDocDueLabel: 'Selected bill due',
  savedReceiptHeading: 'Saved receipt',
  printToast: 'Opening print dialog for this receipt.',
  receiptAriaLabel: 'Printable payment receipt',
  receiptSubtitle: 'Payment Receipt',
  receiptPartyNameField: 'customerNameSnapshot',
  receiptPartyPhoneField: 'customerPhoneSnapshot',
  receiptAmountLabel: 'Amount received',
  receiptRemainingLabel: 'Remaining due',
  allocationDocField: 'billNumberSnapshot',
  recentHeading: 'Recent payments',
  searchPlaceholder: 'Search recent payments',
  loadingText: 'Loading payments...',
  emptyTitle: 'No payments yet',
  emptySearchText: 'Try a different customer or bill number.',
  emptyDefaultText: 'Payments will appear here after saving.',
  tablePartyColumn: 'Customer',
  loadError: 'Unable to load payments',
  loadDocsError: 'Unable to load customer bills',
  saveSuccess: 'Payment saved and dues updated.',
  saveError: 'Unable to save payment',
  formatPartyOption: (customer) => customer.name,
  formatDocOption: (bill) => bill.billNumber,
  listParties: async () => (await customerApi.list({ status: 'active' })).customers,
  listPayments: async (params) => (await paymentApi.list(params)).payments,
  listDueDocs: async (customerId) => (await billApi.list({ customer: customerId, status: 'due' })).bills,
  createPayment: (payload) => paymentApi.create(payload),
};

function Payments() {
  return <PartyPaymentsView config={customerPaymentsConfig} />;
}

export default Payments;
