const Counter = require('../models/Counter');
const { normalizeSearch } = require('./validation');

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function dateRangeQuery(from, to) {
  const range = {};

  if (from) {
    const fromDate = new Date(`${from}T00:00:00.000Z`);
    if (!Number.isNaN(fromDate.getTime())) {
      range.$gte = fromDate;
    }
  }

  if (to) {
    const toDate = new Date(`${to}T23:59:59.999Z`);
    if (!Number.isNaN(toDate.getTime())) {
      range.$lte = toDate;
    }
  }

  return Object.keys(range).length ? range : null;
}

async function nextCounterNumber(name, prefix, session) {
  const counter = await Counter.findOneAndUpdate(
    { name },
    { $inc: { value: 1 } },
    { new: true, upsert: true, session }
  );

  return `${prefix}-${String(counter.value).padStart(5, '0')}`;
}

function buildPartyListQuery(queryParams) {
  const search = normalizeSearch(queryParams.search);
  const status = String(queryParams.status || 'active');
  const query = {};

  if (status === 'active') {
    query.isActive = true;
  } else if (status === 'inactive') {
    query.isActive = false;
  }

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
    ];
  }

  return query;
}

async function ensureUniquePartyPhone(Model, label, phone, excludedId) {
  if (!phone) {
    return;
  }

  const last10 = phone.slice(-10);
  const duplicate = await Model.findOne({
    phone: { $in: [last10, `91${last10}`] },
    ...(excludedId ? { _id: { $ne: excludedId } } : {}),
  });

  if (duplicate) {
    throw httpError(
      409,
      duplicate.isActive
        ? `A ${label} with this phone number already exists`
        : `An inactive ${label} with this phone number already exists. Switch Status to Inactive to view or edit them.`
    );
  }
}

async function summarizePartyActivity({
  partyIds,
  partyField,
  DocModel,
  PaymentModel,
  countField,
  lastDocField,
}) {
  if (partyIds.length === 0) {
    return new Map();
  }

  const [docSummaries, paymentSummaries] = await Promise.all([
    DocModel.aggregate([
      { $match: { [partyField]: { $in: partyIds } } },
      {
        $group: {
          _id: `$${partyField}`,
          totalDocs: { $sum: 1 },
          lastDocAt: { $max: '$createdAt' },
        },
      },
    ]),
    PaymentModel.aggregate([
      { $match: { [partyField]: { $in: partyIds }, status: { $ne: 'reversed' } } },
      {
        $group: {
          _id: `$${partyField}`,
          lastPaymentAt: { $max: '$createdAt' },
        },
      },
    ]),
  ]);

  const summaryByParty = new Map();

  docSummaries.forEach((summary) => {
    const key = summary._id.toString();
    summaryByParty.set(key, {
      ...(summaryByParty.get(key) || {}),
      [countField]: summary.totalDocs,
      [lastDocField]: summary.lastDocAt,
    });
  });

  paymentSummaries.forEach((summary) => {
    const key = summary._id.toString();
    summaryByParty.set(key, {
      ...(summaryByParty.get(key) || {}),
      lastPaymentAt: summary.lastPaymentAt,
    });
  });

  return summaryByParty;
}

module.exports = {
  buildPartyListQuery,
  dateRangeQuery,
  ensureUniquePartyPhone,
  httpError,
  nextCounterNumber,
  roundMoney,
  summarizePartyActivity,
};
