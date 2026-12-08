const mongoose = require('mongoose');
const { recordAudit } = require('./auditService');
const { dateRangeQuery, httpError, roundMoney } = require('../utils/controllerHelpers');
const {
  badRequest,
  normalizeSearch,
  normalizeText,
  optionalObjectId,
  parseMoney,
  requireObjectId,
} = require('../utils/validation');

const PAYMENT_METHODS = ['cash', 'upi', 'bank', 'cheque', 'other'];

function applyPaymentToDocument(doc, amount) {
  const appliedAmount = roundMoney(amount);
  doc.paidAmount = roundMoney(doc.paidAmount + appliedAmount);
  doc.dueAmount = roundMoney(doc.dueAmount - appliedAmount);
  doc.status = doc.dueAmount === 0 ? 'paid' : 'partial';
}

function reversePaymentOnDocument(doc, amount) {
  const reversedAmount = roundMoney(amount);
  doc.paidAmount = roundMoney(Math.max(0, doc.paidAmount - reversedAmount));
  doc.dueAmount = roundMoney(Math.min(doc.total, doc.dueAmount + reversedAmount));
  doc.status = doc.dueAmount === 0 ? 'paid' : doc.paidAmount > 0 ? 'partial' : 'unpaid';
}

function serializePartyPayment(config, payment) {
  return {
    id: payment._id.toString(),
    [config.partyField]: payment[config.partyField]?._id?.toString?.() || payment[config.partyField]?.toString?.(),
    [config.partyNameSnapshotField]: payment[config.partyNameSnapshotField],
    [config.partyPhoneSnapshotField]: payment[config.partyPhoneSnapshotField] || '',
    [config.docField]: payment[config.docField]?._id?.toString?.() || payment[config.docField]?.toString?.() || null,
    amount: payment.amount,
    discountAmount: payment.discountAmount || 0,
    method: payment.method,
    note: payment.note || '',
    allocations: payment.allocations,
    unallocatedAmount: payment.unallocatedAmount,
    status: payment.status || 'active',
    reversedAt: payment.reversedAt || null,
    reverseReason: payment.reverseReason || '',
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

async function listPartyPayments(config, req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const partyId = optionalObjectId(req.query[config.partyField], `${config.partyTitle} id`);
    const method = String(req.query.method || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim().toLowerCase();
    const createdAt = dateRangeQuery(req.query.from, req.query.to);
    const query = {};

    if (partyId) {
      query[config.partyField] = partyId;
    }

    if (PAYMENT_METHODS.includes(method)) {
      query.method = method;
    }

    if (status === 'active') {
      query.status = { $ne: 'reversed' };
    } else if (status === 'reversed') {
      query.status = 'reversed';
    }

    if (createdAt) {
      query.createdAt = createdAt;
    }

    if (search) {
      query.$or = [
        { [config.partyNameSnapshotField]: { $regex: search, $options: 'i' } },
        { [config.partyPhoneSnapshotField]: { $regex: search, $options: 'i' } },
        { [`allocations.${config.allocationDocNumberField}`]: { $regex: search, $options: 'i' } },
      ];
    }

    const payments = await config.PaymentModel.find(query).sort({ createdAt: -1 }).limit(100);
    res.json({ payments: payments.map((payment) => serializePartyPayment(config, payment)) });
  } catch (error) {
    next(error);
  }
}

async function createPartyPayment(config, req, res, next) {
  const session = await mongoose.startSession();

  try {
    let savedPayment;

    await session.withTransaction(async () => {
      const partyId = requireObjectId(req.body[config.partyField], `${config.partyTitle} id`);
      const rawDocTarget = req.body[config.docField];
      const isOpeningDueOnly = rawDocTarget === 'opening_due';
      const docId =
        rawDocTarget && !isOpeningDueOnly
          ? requireObjectId(rawDocTarget, `${config.docTitle} id`)
          : null;
      const amount = parseMoney(req.body.amount, 'Payment amount', { positive: true });
      const discountAmount = parseMoney(req.body.discountAmount ?? 0, 'Settlement discount');
      const settledAmount = roundMoney(amount + discountAmount);
      const method = String(req.body.method || 'cash').trim().toLowerCase();

      if (!PAYMENT_METHODS.includes(method)) {
        throw badRequest('Payment method is invalid');
      }

      const party = await config.PartyModel.findById(partyId).session(session);
      if (!party) {
        throw httpError(404, `${config.partyTitle} not found`);
      }

      if (!party.isActive) {
        throw badRequest(`Payments cannot be recorded for inactive ${config.partyPlural}`);
      }

      if (settledAmount > party.currentDue) {
        throw badRequest(
          discountAmount > 0
            ? `Amount plus discount cannot be greater than ${config.partyLower} due`
            : `Payment cannot be greater than ${config.partyLower} due`
        );
      }

      const allocations = [];
      let unallocatedAmount = 0;

      if (docId) {
        const doc = await config.DocModel.findOne({ _id: docId, [config.partyField]: party._id }).session(session);

        if (!doc) {
          throw httpError(404, `${config.docTitle} not found for this ${config.partyLower}`);
        }

        if (doc.dueAmount <= 0) {
          throw badRequest(`Selected ${config.docLower} is already paid`);
        }

        if (settledAmount > doc.dueAmount) {
          throw badRequest(
            discountAmount > 0
              ? `Amount plus discount cannot be greater than selected ${config.docLower} due`
              : `Payment cannot be greater than selected ${config.docLower} due`
          );
        }

        applyPaymentToDocument(doc, settledAmount);
        await doc.save({ session });
        allocations.push({
          [config.docField]: doc._id,
          [config.allocationDocNumberField]: doc[config.docNumberField],
          amount: settledAmount,
        });
      } else {
        const unpaidDocs = await config.DocModel.find({
          [config.partyField]: party._id,
          dueAmount: { $gt: 0 },
        })
          .sort({ createdAt: 1 })
          .session(session);

        const docDueTotal = roundMoney(unpaidDocs.reduce((sum, doc) => sum + doc.dueAmount, 0));
        const openingDueRemaining = roundMoney(Math.max(party.currentDue - docDueTotal, 0));

        if (isOpeningDueOnly) {
          if (openingDueRemaining <= 0) {
            throw badRequest('No opening due remaining to settle');
          }
          if (settledAmount > openingDueRemaining) {
            throw badRequest(
              discountAmount > 0
                ? 'Amount plus discount cannot be greater than remaining opening due'
                : 'Payment cannot be greater than remaining opening due'
            );
          }
          unallocatedAmount = settledAmount;
        } else {
          let remaining = settledAmount;
          const openingApplied = roundMoney(Math.min(remaining, openingDueRemaining));
          unallocatedAmount = openingApplied;
          remaining = roundMoney(remaining - openingApplied);

          for (const doc of unpaidDocs) {
            if (remaining <= 0) {
              break;
            }

            const appliedAmount = roundMoney(Math.min(remaining, doc.dueAmount));
            applyPaymentToDocument(doc, appliedAmount);
            await doc.save({ session });
            allocations.push({
              [config.docField]: doc._id,
              [config.allocationDocNumberField]: doc[config.docNumberField],
              amount: appliedAmount,
            });
            remaining = roundMoney(remaining - appliedAmount);
          }

          if (remaining > 0) {
            unallocatedAmount = roundMoney(unallocatedAmount + remaining);
          }
        }
      }

      const [payment] = await config.PaymentModel.create(
        [
          {
            [config.partyField]: party._id,
            [config.partyNameSnapshotField]: party.name,
            [config.partyPhoneSnapshotField]: party.phone || '',
            [config.docField]: docId,
            amount,
            discountAmount,
            method,
            note: normalizeText(req.body.note, 500, 'Note'),
            allocations,
            unallocatedAmount,
            status: 'active',
            createdBy: req.user._id,
          },
        ],
        { session }
      );

      party.currentDue = roundMoney(party.currentDue - settledAmount);
      await party.save({ session });
      savedPayment = payment;
    });

    res.status(201).json({ payment: serializePartyPayment(config, savedPayment) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

async function reversePartyPayment(config, req, res, next) {
  const session = await mongoose.startSession();

  try {
    let reversedPayment;

    await session.withTransaction(async () => {
      const paymentId = requireObjectId(req.params.id, 'Payment id');
      const reason = normalizeText(req.body.reason, 500, 'Reverse reason');

      if (!reason) {
        throw badRequest('Reverse reason is required');
      }

      const payment = await config.PaymentModel.findById(paymentId).session(session);
      if (!payment) {
        throw httpError(404, 'Payment not found');
      }

      if (payment.status === 'reversed') {
        throw badRequest('Payment is already reversed');
      }

      const party = await config.PartyModel.findById(payment[config.partyField]).session(session);
      if (!party) {
        throw httpError(404, `${config.partyTitle} not found`);
      }

      for (const allocation of payment.allocations || []) {
        const doc = await config.DocModel.findById(allocation[config.docField]).session(session);
        if (!doc || doc.status === 'cancelled') {
          continue;
        }
        reversePaymentOnDocument(doc, allocation.amount);
        await doc.save({ session });
      }

      const settledAmount = roundMoney(payment.amount + Number(payment.discountAmount || 0));
      party.currentDue = roundMoney(party.currentDue + settledAmount);
      await party.save({ session });

      payment.status = 'reversed';
      payment.reversedAt = new Date();
      payment.reverseReason = reason;
      await payment.save({ session });
      reversedPayment = payment;
    });

    await recordAudit({
      req,
      action: `${config.partyField}_payment_reversed`,
      entityType: config.partyField === 'supplier' ? 'supplier_payment' : 'payment',
      entityId: reversedPayment._id,
      summary: `Reversed ${config.partyLower} payment of ${reversedPayment.amount} for ${reversedPayment[config.partyNameSnapshotField]} (${reversedPayment.reverseReason})`,
    });

    res.json({ payment: serializePartyPayment(config, reversedPayment) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

async function listPartyDues(config, req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const partyQuery = { currentDue: { $gt: 0 } };

    if (search) {
      partyQuery.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const parties = await config.PartyModel.find(partyQuery).sort({ currentDue: -1, createdAt: -1 });
    const partyIds = parties.map((party) => party._id);
    const unpaidDocs = await config.DocModel.find({
      [config.partyField]: { $in: partyIds },
      dueAmount: { $gt: 0 },
    }).sort({ createdAt: 1 });

    const docsByParty = new Map();
    for (const doc of unpaidDocs) {
      const key = doc[config.partyField].toString();
      const existing = docsByParty.get(key) || [];
      existing.push(doc);
      docsByParty.set(key, existing);
    }

    const now = Date.now();
    const minAge = Math.max(0, Number(req.query.minAge || 0));
    const dues = parties
      .map((party) => {
        const docs = docsByParty.get(party._id.toString()) || [];
        const oldestDoc = docs[0] || null;
        const docDueTotal = roundMoney(docs.reduce((total, doc) => total + doc.dueAmount, 0));
        const oldestDueDate = oldestDoc?.createdAt || party.createdAt;
        const ageInDays = Math.max(0, Math.floor((now - new Date(oldestDueDate).getTime()) / 86400000));

        return {
          [config.partyField]: party._id.toString(),
          name: party.name,
          phone: party.phone || '',
          currentDue: party.currentDue,
          creditLimit: party.creditLimit || 0,
          followUpDate: party.followUpDate || null,
          followUpNote: party.followUpNote || '',
          openingDueRemaining: roundMoney(Math.max(party.currentDue - docDueTotal, 0)),
          [config.unpaidCountField]: docs.length,
          [config.oldestDocNumberField]: oldestDoc?.[config.docNumberField] || null,
          oldestDueDate,
          ageInDays,
        };
      })
      .filter((due) => due.ageInDays >= minAge);

    res.json({ dues });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPartyPayment,
  listPartyDues,
  listPartyPayments,
  reversePartyPayment,
};
