const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const { Product, rateModes } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { getOrCreateSettings } = require('./settingsController');
const { applyLocationDelta } = require('./productController');
const { recordAudit } = require('../services/auditService');
const {
  getWhatsAppConfig,
  isWhatsAppConfigured,
  sendWhatsAppBill,
} = require('../services/whatsappService');
const { formatProductDisplayName } = require('../utils/productDisplay');
const {
  dateRangeQuery,
  nextCounterNumber,
  roundMoney,
} = require('../utils/controllerHelpers');
const {
  normalizeSearch,
  normalizeText,
  optionalObjectId,
  parseMoney,
  parsePositiveInteger,
  requireObjectId,
} = require('../utils/validation');

function parsePositiveNumber(value, fieldName) {
  const number = Number(value || 0);

  if (!Number.isFinite(number) || number <= 0) {
    const error = new Error(`${fieldName} must be greater than zero`);
    error.statusCode = 400;
    throw error;
  }

  return number;
}

function customerRateForProduct(customer, product) {
  const exactRateOverride = (customer.rateOverrides || []).find(
    (item) => item.product?.toString?.() === product._id.toString()
  );
  const categorySizeRateOverride = product.variety
    ? (customer.rateOverrides || []).find(
        (item) =>
          !item.product &&
          String(item.category || '').toLowerCase() === String(product.category || '').toLowerCase() &&
          String(item.variety || '').toLowerCase() === String(product.variety || '').toLowerCase()
      )
    : null;
  const rateOverride = exactRateOverride || categorySizeRateOverride;

  return {
    rate: rateOverride ? rateOverride.rate : product.rate,
    rateMode: rateOverride ? rateOverride.rateMode || 'piece' : product.rateMode || 'piece',
  };
}

function packetRateFromPricing(packagingSize, pricing) {
  if (pricing.rateMode === 'piece') {
    return roundMoney(Number(packagingSize || 0) * pricing.rate);
  }

  return pricing.rate;
}

function serializeBill(bill) {
  return {
    id: bill._id.toString(),
    billNumber: bill.billNumber,
    customer: bill.customer?._id?.toString?.() || bill.customer?.toString?.(),
    customerNameSnapshot: bill.customerNameSnapshot,
    customerPhoneSnapshot: bill.customerPhoneSnapshot,
    companySnapshot: bill.companySnapshot,
    items: bill.items,
    subtotal: bill.subtotal,
    discount: bill.discount,
    tax: bill.tax,
    total: bill.total,
    paidAmount: bill.paidAmount,
    dueAmount: bill.dueAmount,
    status: bill.status,
    cancelledAt: bill.cancelledAt,
    cancelReason: bill.cancelReason,
    note: bill.note,
    createdAt: bill.createdAt,
    updatedAt: bill.updatedAt,
  };
}

async function nextBillNumber(session) {
  return nextCounterNumber('bill', 'FL', session);
}

async function getCustomerLastRates(req, res, next) {
  try {
    const customerId = requireObjectId(req.query.customer, 'Customer id');
    const bills = await Bill.find({
      customer: customerId,
      status: { $ne: 'cancelled' },
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .select('billNumber createdAt items');

    const lastRates = {};

    for (const bill of bills) {
      for (const item of bill.items || []) {
        const productId = item.product?.toString?.();
        if (!productId || lastRates[productId]) {
          continue;
        }

        const pcsMatch = String(item.unitSnapshot || '').match(/\d+/);
        lastRates[productId] = {
          product: productId,
          rate: item.rateSnapshot,
          rateMode: item.rateModeSnapshot || 'piece',
          packagingSize: pcsMatch ? Number(pcsMatch[0]) : 0,
          packetCountPerCarton: item.packetCountPerCartonSnapshot || 1,
          billNumber: bill.billNumber,
          billedAt: bill.createdAt,
        };
      }
    }

    res.json({ lastRates });
  } catch (error) {
    next(error);
  }
}

async function listBills(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const customerId = optionalObjectId(req.query.customer, 'Customer id');
    const status = String(req.query.status || '').trim();
    const createdAt = dateRangeQuery(req.query.from, req.query.to);
    const query = {};

    if (customerId) {
      query.customer = customerId;
    }

    if (status === 'due') {
      query.dueAmount = { $gt: 0 };
    } else if (['paid', 'partial', 'unpaid', 'cancelled'].includes(status)) {
      query.status = status;
    }

    if (createdAt) {
      query.createdAt = createdAt;
    }

    if (search) {
      query.$or = [
        { billNumber: { $regex: search, $options: 'i' } },
        { customerNameSnapshot: { $regex: search, $options: 'i' } },
        { customerPhoneSnapshot: { $regex: search, $options: 'i' } },
      ];
    }

    const bills = await Bill.find(query).sort({ createdAt: -1 }).limit(100);
    res.json({ bills: bills.map(serializeBill) });
  } catch (error) {
    next(error);
  }
}

async function getBill(req, res, next) {
  try {
    const bill = await Bill.findById(requireObjectId(req.params.id, 'Bill id'));

    if (!bill) {
      return res.status(404).json({ message: 'Bill not found' });
    }

    res.json({ bill: serializeBill(bill) });
  } catch (error) {
    next(error);
  }
}

async function createBill(req, res, next) {
  const session = await mongoose.startSession();

  try {
    let savedBill;

    await session.withTransaction(async () => {
      const customerId = requireObjectId(req.body.customer, 'Customer id');
      const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
      const settings = await getOrCreateSettings();
      const discount =
        req.body.discount === undefined
          ? settings.defaultDiscount
          : parseMoney(req.body.discount, 'Discount');
      const tax =
        req.body.tax === undefined ? settings.defaultTax : parseMoney(req.body.tax, 'Tax');
      const paidAmount = parseMoney(req.body.paidAmount, 'Paid amount');

      if (rawItems.length === 0) {
        const error = new Error('At least one product is required');
        error.statusCode = 400;
        throw error;
      }

      if (rawItems.length > 50) {
        const error = new Error('A bill can contain at most 50 product lines');
        error.statusCode = 400;
        throw error;
      }

      const rawProductIds = rawItems.map((item) => requireObjectId(item.product, 'Product id'));
      const totalRequestedByProduct = new Map();
      for (const rawItem of rawItems) {
        const pid = requireObjectId(rawItem.product, 'Product id');
        const qty = parsePositiveNumber(rawItem.quantity, 'Quantity');
        totalRequestedByProduct.set(pid, roundMoney((totalRequestedByProduct.get(pid) || 0) + qty));
      }

      const customer = await Customer.findById(customerId).session(session);
      if (!customer || !customer.isActive) {
        const error = new Error('Active customer not found');
        error.statusCode = 400;
        throw error;
      }

      const items = [];
      const movementPayloads = [];
      const initialStockByProduct = new Map();
      let subtotal = 0;

      for (let idx = 0; idx < rawItems.length; idx += 1) {
        const rawItem = rawItems[idx];
        const productId = rawProductIds[idx];
        const quantity = parsePositiveNumber(rawItem.quantity, 'Quantity');

        const product = await Product.findById(productId).session(session);
        if (!product || !product.isActive) {
          const error = new Error('Active product not found');
          error.statusCode = 400;
          throw error;
        }

        if (!initialStockByProduct.has(productId)) {
          initialStockByProduct.set(productId, product.currentStock);
          const totalRequested = totalRequestedByProduct.get(productId) || quantity;
          if (product.currentStock < totalRequested) {
            const detail =
              totalRequested > quantity
                ? ` (${totalRequested} requested across bill lines)`
                : '';
            const error = new Error(`${formatProductDisplayName(product)} has only ${product.currentStock} in stock${detail}`);
            error.statusCode = 400;
            throw error;
          }
        }

        if (product.currentStock < quantity) {
          const error = new Error(`${formatProductDisplayName(product)} has only ${product.currentStock} in stock`);
          error.statusCode = 400;
          throw error;
        }

        const defaultPricing = customerRateForProduct(customer, product);
        const submittedRateMode = String(rawItem.rateMode || defaultPricing.rateMode || 'piece').trim().toLowerCase();
        const pricing = {
          rate: rawItem.rate === undefined ? defaultPricing.rate : parsePositiveNumber(rawItem.rate, 'Rate'),
          rateMode: rateModes.includes(submittedRateMode) ? submittedRateMode : defaultPricing.rateMode,
        };
        const rawPackagingSize = rawItem.packagingSize ?? rawItem.cupsPerPacket;
        const hasPackagingSize =
          rawPackagingSize !== undefined && rawPackagingSize !== null && String(rawPackagingSize).trim() !== '';
        const packagingSize =
          pricing.rateMode === 'piece'
            ? parsePositiveInteger(
                hasPackagingSize ? rawPackagingSize : product.packagingSize,
                'Pieces per packet'
              )
            : hasPackagingSize
              ? parsePositiveInteger(rawPackagingSize, 'Pieces per packet')
              : 0;
        const productBaseMode = product.rateMode || 'piece';
        let comparableRate = pricing.rate;
        if (pricing.rateMode !== productBaseMode && packagingSize > 0) {
          comparableRate =
            productBaseMode === 'piece' ? pricing.rate / packagingSize : pricing.rate * packagingSize;
        }
        if (comparableRate + 1e-8 < Number(product.rate || 0)) {
          const error = new Error(
            `${formatProductDisplayName(product)} billing rate cannot be less than base rate (${product.rate})`
          );
          error.statusCode = 400;
          throw error;
        }
        const rawPacketCount = rawItem.packetCountPerCarton ?? rawItem.packetsPerCarton;
        const hasPacketCount =
          rawPacketCount !== undefined && rawPacketCount !== null && String(rawPacketCount).trim() !== '';
        const packetCountPerCarton = parsePositiveInteger(
          hasPacketCount ? rawPacketCount : product.packetCountPerCarton || 1,
          'Packets per carton'
        );
        const effectivePacketRate = packetRateFromPricing(packagingSize, pricing);
        const lineTotal = roundMoney(effectivePacketRate * packetCountPerCarton * quantity);
        subtotal = roundMoney(subtotal + lineTotal);
        const previousStock = product.currentStock;
        const newStock = roundMoney(previousStock - quantity);
        applyLocationDelta(product, rawItem.location || req.body.location, -quantity);

        product.currentStock = newStock;
        await product.save({ session });

        items.push({
          product: product._id,
          productNameSnapshot: formatProductDisplayName(product),
          categorySnapshot: product.category,
          varietySnapshot: product.variety || '',
          unitSnapshot: packagingSize > 0 ? `${packagingSize} pcs` : 'packet',
          rateSnapshot: pricing.rate,
          rateModeSnapshot: pricing.rateMode,
          packetCountPerCartonSnapshot: packetCountPerCarton,
          effectivePacketRateSnapshot: effectivePacketRate,
          quantity,
          lineTotal,
        });

        movementPayloads.push({
          product: product._id,
          type: 'out',
          quantity,
          previousStock,
          newStock,
          reason: 'sale',
          note: 'Bill sale',
          createdBy: req.user._id,
        });
      }

      if (discount > subtotal) {
        const error = new Error('Discount cannot be greater than subtotal');
        error.statusCode = 400;
        throw error;
      }

      const total = roundMoney(subtotal - discount + tax);
      if (paidAmount > total) {
        const error = new Error('Paid amount cannot be greater than bill total');
        error.statusCode = 400;
        throw error;
      }

      const dueAmount = roundMoney(total - paidAmount);
      const status = dueAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
      const billNumber = await nextBillNumber(session);

      const [bill] = await Bill.create(
        [
          {
            billNumber,
            customer: customer._id,
            customerNameSnapshot: customer.name,
            customerPhoneSnapshot: customer.phone,
            companySnapshot: {
              companyName: settings.companyName,
              address: settings.address,
              phone: settings.phone,
              logoUrl: settings.logoUrl,
              footerNote: settings.footerNote,
              billTitle: settings.billTitle,
              upiId: settings.upiId || '',
              bankDetails: settings.bankDetails || '',
            },
            items,
            subtotal,
            discount,
            tax,
            total,
            paidAmount,
            dueAmount,
            status,
            note: normalizeText(req.body.note, 500, 'Note'),
            createdBy: req.user._id,
          },
        ],
        { session }
      );

      await StockMovement.create(
        movementPayloads.map((movement) => ({ ...movement, bill: bill._id })),
        { session, ordered: true }
      );

      customer.currentDue = roundMoney(customer.currentDue + dueAmount);
      await customer.save({ session });
      savedBill = bill;
    });

    res.status(201).json({ bill: serializeBill(savedBill) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

async function cancelBill(req, res, next) {
  const session = await mongoose.startSession();

  try {
    let cancelledBill;

    await session.withTransaction(async () => {
      const bill = await Bill.findById(requireObjectId(req.params.id, 'Bill id')).session(session);

      if (!bill) {
        const error = new Error('Bill not found');
        error.statusCode = 404;
        throw error;
      }

      if (bill.status === 'cancelled') {
        const error = new Error('Bill is already cancelled');
        error.statusCode = 400;
        throw error;
      }

      if (bill.paidAmount > 0) {
        const error = new Error('Bills with recorded payments cannot be cancelled. Reverse or adjust the payment first.');
        error.statusCode = 400;
        throw error;
      }

      const reason = normalizeText(req.body.reason, 500, 'Cancel reason');
      if (!reason) {
        const error = new Error('Cancel reason is required');
        error.statusCode = 400;
        throw error;
      }

      for (const item of bill.items) {
        const product = await Product.findById(item.product).session(session);
        if (!product) {
          continue;
        }

        const previousStock = product.currentStock;
        const newStock = roundMoney(previousStock + Number(item.quantity || 0));
        applyLocationDelta(product, 'Main Godown', Number(item.quantity || 0));
        product.currentStock = newStock;
        await product.save({ session });

        await StockMovement.create(
          [
            {
              product: product._id,
              type: 'in',
              quantity: item.quantity,
              previousStock,
              newStock,
              reason: 'return',
              note: `Cancelled ${bill.billNumber}: ${reason}`,
              bill: bill._id,
              createdBy: req.user._id,
            },
          ],
          { session }
        );
      }

      const customer = await Customer.findById(bill.customer).session(session);
      if (customer) {
        customer.currentDue = roundMoney(Math.max(0, customer.currentDue - bill.dueAmount));
        await customer.save({ session });
      }

      bill.dueAmount = 0;
      bill.status = 'cancelled';
      bill.cancelledAt = new Date();
      bill.cancelReason = reason;
      await bill.save({ session });
      cancelledBill = bill;
    });

    await recordAudit({
      req,
      action: 'bill_cancelled',
      entityType: 'bill',
      entityId: cancelledBill._id,
      summary: `Cancelled bill ${cancelledBill.billNumber} (${cancelledBill.cancelReason})`,
    });

    res.json({ bill: serializeBill(cancelledBill) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

async function getWhatsAppStatus(_req, res) {
  const config = getWhatsAppConfig();
  res.json({
    configured: isWhatsAppConfigured(),
    autoSendOnCreate: config.autoSendOnCreate,
    hasTestRecipient: Boolean(config.testRecipient),
    templateName: config.templateName || '',
  });
}

async function sendBillWhatsApp(req, res, next) {
  try {
    const bill = await Bill.findById(requireObjectId(req.params.id, 'Bill id'));

    if (!bill) {
      const error = new Error('Bill not found');
      error.statusCode = 404;
      throw error;
    }

    if (bill.status === 'cancelled') {
      const error = new Error('Cancelled bills cannot be sent on WhatsApp');
      error.statusCode = 400;
      throw error;
    }

    const to = normalizeText(req.body?.to, 30, 'Recipient phone');
    const mode = normalizeText(req.body?.mode, 20, 'Send mode');
    const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';

    const result = await sendWhatsAppBill({
      bill: serializeBill(bill),
      to,
      imageDataUrl,
      mode,
    });

    await recordAudit({
      req,
      action: 'bill_whatsapp_sent',
      entityType: 'bill',
      entityId: bill._id,
      summary: `Sent bill ${bill.billNumber} via WhatsApp (${result.mode}) to ${result.to}`,
    });

    res.json({
      message: `Bill ${bill.billNumber} sent via WhatsApp to +${result.to}`,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  cancelBill,
  createBill,
  getBill,
  getCustomerLastRates,
  getWhatsAppStatus,
  listBills,
  sendBillWhatsApp,
};
