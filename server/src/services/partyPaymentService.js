const mongoose = require('mongoose');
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

function serializePartyPayment(config, payment) {
  return {
    id: payment._id.toString(),
    [config.partyField]: payment[config.partyField]?._id?.toString?.() || payment[config.partyField]?.toString?.(),
    [config.partyNameSnapshotField]: payment[config.partyNameSnapshotField],
    [config.partyPhoneSnapshotField]: payment[config.partyPhoneSnapshotField] || '',
    [config.docField]: payment[config.docField]?._id?.toString?.() || payment[config.docField]?.toString?.() || null,
    amount: payment.amount,
    method: payment.method,
    note: payment.note || '',
    allocations: payment.allocations,
    unallocatedAmount: payment.unallocatedAmount,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

async function listPartyPayments(config, req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const partyId = optionalObjectId(req.query[config.partyField], `${config.partyTitle} id`);
    const method = String(req.query.method || '').trim().toLowerCase();
    const createdAt = dateRangeQuery(req.query.from, req.query.to);
    const query = {};

    if (partyId) {
      query[config.partyField] = partyId;
    }

    if (PAYMENT_METHODS.includes(method)) {
      query.method = method;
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
      const docId = req.body[config.docField]
        ? requireObjectId(req.body[config.docField], `${config.docTitle} id`)
        : null;
      const amount = parseMoney(req.body.amount, 'Payment amount', { positive: true });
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

      if (amount > party.currentDue) {
        throw badRequest(`Payment cannot be greater than ${config.partyLower} due`);
      }

      const allocations = [];
      let remaining = amount;

      if (docId) {
        const doc = await config.DocModel.findOne({ _id: docId, [config.partyField]: party._id }).session(session);

        if (!doc) {
          throw httpError(404, `${config.docTitle} not found for this ${config.partyLower}`);
        }

        if (doc.dueAmount <= 0) {
          throw badRequest(`Selected ${config.docLower} is already paid`);
        }

        if (amount > doc.dueAmount) {
          throw badRequest(`Payment cannot be greater than selected ${config.docLower} due`);
        }

        applyPaymentToDocument(doc, amount);
        await doc.save({ session });
        allocations.push({
          [config.docField]: doc._id,
          [config.allocationDocNumberField]: doc[config.docNumberField],
          amount,
        });
        remaining = 0;
      } else {
        const unpaidDocs = await config.DocModel.find({
          [config.partyField]: party._id,
          dueAmount: { $gt: 0 },
        })
          .sort({ createdAt: 1 })
          .session(session);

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
      }

      const [payment] = await config.PaymentModel.create(
        [
          {
            [config.partyField]: party._id,
            [config.partyNameSnapshotField]: party.name,
            [config.partyPhoneSnapshotField]: party.phone || '',
            [config.docField]: docId,
            amount,
            method,
            note: normalizeText(req.body.note, 500, 'Note'),
            allocations,
            unallocatedAmount: remaining,
            createdBy: req.user._id,
          },
        ],
        { session }
      );

      party.currentDue = roundMoney(party.currentDue - amount);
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
};
