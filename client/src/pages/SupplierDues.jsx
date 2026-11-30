import React from 'react';
import { supplierPaymentApi } from '../services/api';
import PartyDuesView from '../components/PartyDuesView.jsx';

const supplierDuesConfig = {
  eyebrow: 'Supplier Dues / Payable',
  title: 'Supplier payable dues',
  totalLabel: 'Total payable due',
  highlightTotalDue: true,
  countLabel: 'Suppliers with due',
  searchPlaceholder: 'Search suppliers by name or phone',
  loadError: 'Unable to load supplier dues',
  tableHeading: 'Suppliers to pay',
  loadingText: 'Loading supplier dues...',
  emptyTitle: 'No supplier dues',
  emptySearchText: 'Try a different supplier or phone.',
  emptyDefaultText: 'All supplier accounts are settled.',
  partyColumn: 'Supplier',
  rowKey: 'supplier',
  unpaidCountColumn: 'Unpaid purchases',
  unpaidCountField: 'unpaidPurchases',
  oldestDocColumn: 'Oldest purchase',
  oldestDocField: 'oldestPurchaseNumber',
  paymentRoute: '/supplier-payments',
  payAriaLabel: 'Pay supplier',
  ledgerRoute: '/suppliers',
  ledgerAriaLabel: 'Supplier ledger',
  ledgerTitle: 'View supplier ledger',
  callTitle: 'Call supplier',
  enableWhatsapp: false,
  fetchDues: (params) => supplierPaymentApi.dues(params),
};

function SupplierDues() {
  return <PartyDuesView config={supplierDuesConfig} />;
}

export default SupplierDues;
