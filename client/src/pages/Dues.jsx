import React from 'react';
import { paymentApi } from '../services/api';
import PartyDuesView from '../components/PartyDuesView.jsx';

const customerDuesConfig = {
  eyebrow: 'Dues / Outstanding',
  title: 'Customer outstanding',
  totalLabel: 'Total outstanding',
  highlightTotalDue: false,
  countLabel: 'Customers with due',
  searchPlaceholder: 'Search outstanding customers',
  loadError: 'Unable to load dues',
  tableHeading: 'Outstanding customers',
  loadingText: 'Loading dues...',
  emptyTitle: 'No outstanding dues',
  emptySearchText: 'Try a different customer or phone.',
  emptyDefaultText: 'All customer dues are clear.',
  partyColumn: 'Customer',
  rowKey: 'customer',
  unpaidCountColumn: 'Unpaid bills',
  unpaidCountField: 'unpaidBills',
  oldestDocColumn: 'Oldest bill',
  oldestDocField: 'oldestBillNumber',
  paymentRoute: '/payments',
  payAriaLabel: 'Record payment',
  ledgerRoute: '/customers',
  ledgerAriaLabel: 'Customer ledger',
  ledgerTitle: 'View customer ledger',
  callTitle: 'Call customer',
  enableWhatsapp: true,
  fetchDues: (params) => paymentApi.dues(params),
};

function Dues() {
  return <PartyDuesView config={customerDuesConfig} />;
}

export default Dues;
