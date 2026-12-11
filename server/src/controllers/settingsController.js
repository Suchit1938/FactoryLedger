const Settings = require('../models/Settings');
const { recordAudit } = require('../services/auditService');
const {
  normalizePhone,
  normalizeText,
  normalizeUrl,
  parseMoney,
} = require('../utils/validation');

function normalizeLocations(rawLocations) {
  const list = Array.isArray(rawLocations)
    ? rawLocations
    : typeof rawLocations === 'string'
      ? rawLocations.split(',')
      : [];

  const seen = new Set();
  const cleaned = [];
  for (const raw of list) {
    const label = normalizeText(raw, 50, 'Warehouse location');
    if (!label) {
      continue;
    }
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(label);
    }
  }

  return cleaned.length > 0 ? cleaned : ['Main Godown'];
}

function serializeSettings(settings) {
  const locations = settings.warehouseLocations?.length ? settings.warehouseLocations : ['Main Godown'];
  return {
    id: settings._id.toString(),
    companyName: settings.companyName,
    address: settings.address,
    phone: settings.phone,
    logoUrl: settings.logoUrl,
    footerNote: settings.footerNote,
    defaultTax: settings.defaultTax,
    defaultDiscount: settings.defaultDiscount,
    billTitle: settings.billTitle,
    upiId: settings.upiId || '',
    bankDetails: settings.bankDetails || '',
    monthlyWarehouseRent: settings.monthlyWarehouseRent || 0,
    openingCashBalance: settings.openingCashBalance || 0,
    openingBankBalance: settings.openingBankBalance || 0,
    warehouseLocations: locations,
    updatedAt: settings.updatedAt,
  };
}

async function getOrCreateSettings() {
  let settings = await Settings.findOne().sort({ createdAt: 1 });

  if (!settings) {
    settings = await Settings.create({});
  }

  return settings;
}

async function getSettings(_req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    res.json({ settings: serializeSettings(settings) });
  } catch (error) {
    next(error);
  }
}

async function updateSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();

    settings.companyName = normalizeText(req.body.companyName, 100, 'Company name') || 'FactoryLedger';
    settings.address = normalizeText(req.body.address, 700, 'Address');
    settings.phone = normalizePhone(req.body.phone);
    settings.logoUrl = normalizeUrl(req.body.logoUrl, 'Logo URL');
    settings.footerNote = normalizeText(req.body.footerNote, 300, 'Footer note');
    settings.defaultTax = parseMoney(req.body.defaultTax, 'Default tax');
    settings.defaultDiscount = parseMoney(req.body.defaultDiscount, 'Default discount');
    settings.billTitle = normalizeText(req.body.billTitle, 80, 'Bill title') || 'Paper Tea Cup Bill';
    settings.upiId = normalizeText(req.body.upiId, 100, 'UPI ID');
    settings.bankDetails = normalizeText(req.body.bankDetails, 300, 'Bank details');
    if (req.body.monthlyWarehouseRent !== undefined) {
      settings.monthlyWarehouseRent = parseMoney(
        req.body.monthlyWarehouseRent,
        'Monthly warehouse rent'
      );
    }
    if (req.body.openingCashBalance !== undefined) {
      settings.openingCashBalance = parseMoney(
        req.body.openingCashBalance,
        'Opening cash balance'
      );
    }
    if (req.body.openingBankBalance !== undefined) {
      settings.openingBankBalance = parseMoney(
        req.body.openingBankBalance,
        'Opening bank balance'
      );
    }
    if (req.body.warehouseLocations !== undefined) {
      settings.warehouseLocations = normalizeLocations(req.body.warehouseLocations);
    }
    settings.updatedBy = req.user._id;

    await settings.save();
    await recordAudit({
      req,
      action: 'settings_updated',
      entityType: 'settings',
      entityId: settings._id,
      summary: `Updated settings for ${settings.companyName}`,
    });
    res.json({ settings: serializeSettings(settings) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getOrCreateSettings,
  getSettings,
  updateSettings,
};
