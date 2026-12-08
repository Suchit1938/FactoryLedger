const { roundMoney } = require('../utils/controllerHelpers');
const { badRequest } = require('../utils/validation');

function parseStatementRange(query = {}) {
  const hasFrom = Boolean(query.from);
  const hasTo = Boolean(query.to);

  if (!hasFrom && !hasTo) {
    return { from: null, to: null };
  }

  const from = hasFrom ? new Date(query.from) : null;
  const to = hasTo ? new Date(query.to) : null;

  if (from) {
    if (Number.isNaN(from.getTime())) {
      throw badRequest('From date is invalid');
    }
    from.setHours(0, 0, 0, 0);
  }

  if (to) {
    if (Number.isNaN(to.getTime())) {
      throw badRequest('To date is invalid');
    }
    to.setHours(23, 59, 59, 999);
  }

  if (from && to && from > to) {
    throw badRequest('To date must be after from date');
  }

  return { from, to };
}

function formatDocAllocations(payment, allocationDocNumberField) {
  const parts = [];
  if (Number(payment.unallocatedAmount || 0) > 0) {
    parts.push(`Opening due (${roundMoney(payment.unallocatedAmount)})`);
  }
  for (const allocation of payment.allocations || []) {
    parts.push(`${allocation[allocationDocNumberField]} (${roundMoney(allocation.amount)})`);
  }
  return parts.join(', ');
}

async function buildPartyStatement({
  party,
  partyType,
  DocModel,
  PaymentModel,
  partyField,
  docNumberField,
  allocationDocNumberField,
  query,
}) {
  const { from, to } = parseStatementRange(query);

  const [docs, payments] = await Promise.all([
    DocModel.find({
      [partyField]: party._id,
      status: { $ne: 'cancelled' },
    }).sort({ createdAt: 1, _id: 1 }),
    PaymentModel.find({
      [partyField]: party._id,
      status: { $ne: 'reversed' },
    }).sort({ createdAt: 1, _id: 1 }),
  ]);

  const allocatedByDocId = new Map();
  for (const payment of payments) {
    for (const allocation of payment.allocations || []) {
      const docId = allocation[partyType === 'customer' ? 'bill' : 'purchase']?.toString?.();
      if (!docId) {
        continue;
      }
      allocatedByDocId.set(docId, roundMoney((allocatedByDocId.get(docId) || 0) + Number(allocation.amount || 0)));
    }
  }

  const events = [];
  const docLabel = partyType === 'customer' ? 'Bill' : 'Purchase';

  for (const doc of docs) {
    const docId = doc._id.toString();
    const docTimestamp = new Date(doc.createdAt).getTime();
    const itemCount = doc.items?.length || 0;
    const refParts = [`${itemCount} item${itemCount === 1 ? '' : 's'}`];
    if (doc.supplierBillNumber) {
      refParts.push(`Ref: ${doc.supplierBillNumber}`);
    }
    if (doc.note) {
      refParts.push(doc.note);
    }

    events.push({
      id: `${partyType}-doc-${docId}`,
      timestamp: docTimestamp,
      order: 0,
      date: doc.createdAt,
      type: partyType === 'customer' ? 'bill' : 'purchase',
      typeLabel: docLabel,
      reference: doc[docNumberField],
      details: refParts.join(' · '),
      debit: roundMoney(doc.total),
      credit: 0,
      docId,
    });

    const totalAllocated = allocatedByDocId.get(docId) || 0;
    const paidAtCreation = roundMoney(Math.max(0, Number(doc.paidAmount || 0) - totalAllocated));

    if (paidAtCreation > 0) {
      events.push({
        id: `${partyType}-doc-paid-${docId}`,
        timestamp: docTimestamp,
        order: 1,
        date: doc.createdAt,
        type: 'on_doc_payment',
        typeLabel: 'Paid on ' + docLabel.toLowerCase(),
        reference: doc[docNumberField],
        details: `Paid while creating ${docLabel.toLowerCase()}`,
        debit: 0,
        credit: paidAtCreation,
        docId,
      });
    }
  }

  for (const payment of payments) {
    const paymentId = payment._id.toString();
    const discountAmount = roundMoney(payment.discountAmount || 0);
    const settledAmount = roundMoney(Number(payment.amount || 0) + discountAmount);
    const detailParts = [`Method: ${String(payment.method || 'cash').toUpperCase()}`];
    if (discountAmount > 0) {
      detailParts.push(`Paid ${roundMoney(payment.amount)} + Discount ${discountAmount}`);
    }
    const allocSummary = formatDocAllocations(payment, allocationDocNumberField);
    if (allocSummary) {
      detailParts.push(`Applied: ${allocSummary}`);
    }
    if (payment.note) {
      detailParts.push(payment.note);
    }

    events.push({
      id: `${partyType}-pay-${paymentId}`,
      timestamp: new Date(payment.createdAt).getTime(),
      order: 2,
      date: payment.createdAt,
      type: 'payment',
      typeLabel: partyType === 'customer' ? 'Payment In' : 'Payment Out',
      reference: String(payment.method || 'cash').toUpperCase(),
      details: detailParts.join(' · '),
      debit: 0,
      credit: settledAmount,
      paymentId,
    });
  }

  events.sort((left, right) => {
    if (left.timestamp !== right.timestamp) {
      return left.timestamp - right.timestamp;
    }
    return left.order - right.order;
  });

  const fromTime = from ? from.getTime() : null;
  const toTime = to ? to.getTime() : null;

  let runningBalance = roundMoney(party.openingDue || 0);
  let openingBalance = runningBalance;
  let totalDebit = 0;
  let totalCredit = 0;
  const rows = [];

  for (const event of events) {
    if (fromTime != null && event.timestamp < fromTime) {
      runningBalance = roundMoney(runningBalance + event.debit - event.credit);
      openingBalance = runningBalance;
      continue;
    }

    if (toTime != null && event.timestamp > toTime) {
      continue;
    }

    runningBalance = roundMoney(runningBalance + event.debit - event.credit);
    totalDebit = roundMoney(totalDebit + event.debit);
    totalCredit = roundMoney(totalCredit + event.credit);

    rows.push({
      id: event.id,
      date: event.date,
      type: event.type,
      typeLabel: event.typeLabel,
      reference: event.reference,
      details: event.details,
      debit: event.debit,
      credit: event.credit,
      balance: runningBalance,
      docId: event.docId || null,
      paymentId: event.paymentId || null,
    });
  }

  return {
    party: {
      id: party._id.toString(),
      name: party.name,
      phone: party.phone || '',
      address: party.address || '',
      openingDue: roundMoney(party.openingDue || 0),
      currentDue: roundMoney(party.currentDue || 0),
      isActive: party.isActive,
    },
    from: from ? from.toISOString() : null,
    to: to ? to.toISOString() : null,
    openingBalance,
    totalDebit,
    totalCredit,
    closingBalance: runningBalance,
    rows,
  };
}

module.exports = {
  buildPartyStatement,
};
