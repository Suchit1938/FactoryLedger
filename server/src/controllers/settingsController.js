const Settings = require('../models/Settings');
const {
  normalizeGstin,
  normalizePhone,
  normalizeText,
  normalizeUrl,
  parseMoney,
} = require('../utils/validation');

function parseNonNegativeNumber(value, fieldName) {
  return parseMoney(value, fieldName);
}

function serializeSettings(settings) {
  return {
    id: settings._id.toString(),
    companyName: settings.companyName,
    address: settings.address,
    phone: settings.phone,
    gstNumber: settings.gstNumber,
    logoUrl: settings.logoUrl,
    footerNote: settings.footerNote,
    defaultTax: settings.defaultTax,
    defaultDiscount: settings.defaultDiscount,
    billTitle: settings.billTitle,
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
    settings.gstNumber = normalizeGstin(req.body.gstNumber);
    settings.logoUrl = normalizeUrl(req.body.logoUrl, 'Logo URL');
    settings.footerNote = normalizeText(req.body.footerNote, 300, 'Footer note');
    settings.defaultTax = parseNonNegativeNumber(req.body.defaultTax, 'Default tax');
    settings.defaultDiscount = parseNonNegativeNumber(req.body.defaultDiscount, 'Default discount');
    settings.billTitle = normalizeText(req.body.billTitle, 80, 'Bill title') || 'Paper Tea Cup Bill';
    settings.updatedBy = req.user._id;

    await settings.save();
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
