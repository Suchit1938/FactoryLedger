const AuditLog = require('../models/AuditLog');
const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const { Expense } = require('../models/Expense');
const Payment = require('../models/Payment');
const { Product } = require('../models/Product');
const Purchase = require('../models/Purchase');
const Settings = require('../models/Settings');
const { StockMovement } = require('../models/StockMovement');
const { Supplier } = require('../models/Supplier');
const SupplierPayment = require('../models/SupplierPayment');
const { recordAudit } = require('../services/auditService');

function serializeAuditLog(log) {
  return {
    id: log._id.toString(),
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    summary: log.summary,
    details: log.details || {},
    actorName: log.actorName || 'Owner',
    actorRole: log.actorRole || 'owner',
    createdAt: log.createdAt,
  };
}

async function listAuditLogs(req, res, next) {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));
    const action = String(req.query.action || '').trim();
    const query = action ? { action } : {};

    const logs = await AuditLog.find(query).sort({ createdAt: -1 }).limit(limit);
    res.json({ logs: logs.map(serializeAuditLog) });
  } catch (error) {
    next(error);
  }
}

async function exportBackup(req, res, next) {
  try {
    const [
      settings,
      customers,
      suppliers,
      products,
      bills,
      purchases,
      payments,
      supplierPayments,
      expenses,
      stockMovements,
    ] = await Promise.all([
      Settings.find().lean(),
      Customer.find().lean(),
      Supplier.find().lean(),
      Product.find().lean(),
      Bill.find().sort({ createdAt: -1 }).lean(),
      Purchase.find().sort({ createdAt: -1 }).lean(),
      Payment.find().sort({ createdAt: -1 }).lean(),
      SupplierPayment.find().sort({ createdAt: -1 }).lean(),
      Expense.find().sort({ expenseDate: -1 }).lean(),
      StockMovement.find().sort({ createdAt: -1 }).lean(),
    ]);

    await recordAudit({
      req,
      action: 'backup_exported',
      entityType: 'system',
      summary: 'Exported full FactoryLedger JSON backup',
      details: {
        customers: customers.length,
        suppliers: suppliers.length,
        products: products.length,
        bills: bills.length,
        purchases: purchases.length,
        expenses: expenses.length,
      },
    });

    res.json({
      backupVersion: 1,
      app: 'FactoryLedger',
      exportedAt: new Date().toISOString(),
      counts: {
        customers: customers.length,
        suppliers: suppliers.length,
        products: products.length,
        bills: bills.length,
        purchases: purchases.length,
        payments: payments.length,
        supplierPayments: supplierPayments.length,
        expenses: expenses.length,
        stockMovements: stockMovements.length,
      },
      data: {
        settings,
        customers,
        suppliers,
        products,
        bills,
        purchases,
        payments,
        supplierPayments,
        expenses,
        stockMovements,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  exportBackup,
  listAuditLogs,
};
