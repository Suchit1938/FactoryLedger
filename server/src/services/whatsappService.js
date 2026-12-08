const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const DEFAULT_GRAPH_VERSION = 'v21.0';
const ENV_FILE_PATH = path.resolve(__dirname, '../../.env');

function readRuntimeEnvOverrides() {
  if (process.env.NODE_ENV === 'test' || process.env.NODE_TEST_CONTEXT) {
    return {};
  }

  try {
    if (!fs.existsSync(ENV_FILE_PATH)) {
      return {};
    }
    return dotenv.parse(fs.readFileSync(ENV_FILE_PATH, 'utf8'));
  } catch (_error) {
    return {};
  }
}

function stripWrappingQuotes(value) {
  const text = String(value || '').trim();
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    return text.slice(1, -1).trim();
  }
  return text;
}

function getWhatsAppConfig() {
  const fileEnv = readRuntimeEnvOverrides();
  const readVar = (key, fallback = '') =>
    stripWrappingQuotes(fileEnv[key] || process.env[key] || fallback);

  const token = readVar('WHATSAPP_TOKEN');
  const phoneNumberId = readVar('WHATSAPP_PHONE_NUMBER_ID');
  const apiVersion = readVar('WHATSAPP_API_VERSION', DEFAULT_GRAPH_VERSION) || DEFAULT_GRAPH_VERSION;
  const templateName = readVar('WHATSAPP_TEMPLATE_NAME');
  const templateLanguage = readVar('WHATSAPP_TEMPLATE_LANGUAGE', 'en_US') || 'en_US';
  const testRecipient = readVar('WHATSAPP_TEST_RECIPIENT');
  const autoSendRaw = readVar('WHATSAPP_AUTO_SEND').toLowerCase();
  const autoSendOnCreate = autoSendRaw ? !['false', '0', 'no', 'off'].includes(autoSendRaw) : true;

  return {
    token,
    phoneNumberId,
    apiVersion,
    templateName,
    templateLanguage,
    testRecipient,
    autoSendOnCreate,
  };
}

function isWhatsAppConfigured() {
  const { token, phoneNumberId } = getWhatsAppConfig();
  return Boolean(token && phoneNumberId);
}

function formatWhatsAppPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');

  if (!digits) {
    return '';
  }

  if (/^[6-9]\d{9}$/.test(digits)) {
    return `91${digits}`;
  }

  if (/^0[6-9]\d{9}$/.test(digits)) {
    return `91${digits.slice(1)}`;
  }

  if (/^\d{10,15}$/.test(digits)) {
    return digits;
  }

  return '';
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatItemLine(item) {
  const qty = Number(item?.quantity || 0);
  const packetCount = Number(item?.packetCountPerCartonSnapshot || 1);
  const name = [item?.productNameSnapshot, item?.varietySnapshot].filter(Boolean).join(' ').trim() || 'Item';
  return `• ${name}: ${qty} ctn x ${packetCount} pkt = ₹${formatMoney(item?.lineTotal)}`;
}

function buildBillWhatsAppText(bill) {
  if (!bill) {
    return '';
  }

  const companyName = bill.companySnapshot?.companyName || 'FactoryLedger';
  const lines = [
    `*${companyName}*`,
    `Bill: *${bill.billNumber}*`,
    `Customer: ${bill.customerNameSnapshot}`,
  ];

  const formattedDate = formatDate(bill.createdAt);
  if (formattedDate) {
    lines.push(`Date: ${formattedDate}`);
  }

  lines.push('');
  for (const item of bill.items || []) {
    lines.push(formatItemLine(item));
  }

  lines.push('');
  if (Number(bill.discount || 0) > 0 || Number(bill.tax || 0) > 0) {
    lines.push(`Subtotal: ₹${formatMoney(bill.subtotal)}`);
    if (Number(bill.discount || 0) > 0) {
      lines.push(`Discount: ₹${formatMoney(bill.discount)}`);
    }
    if (Number(bill.tax || 0) > 0) {
      lines.push(`Tax: ₹${formatMoney(bill.tax)}`);
    }
  }

  lines.push(`*Total: ₹${formatMoney(bill.total)}*`);
  if (Number(bill.paidAmount || 0) > 0) {
    lines.push(`Paid: ₹${formatMoney(bill.paidAmount)}`);
  }
  if (Number(bill.dueAmount || 0) > 0) {
    lines.push(`*Balance Due: ₹${formatMoney(bill.dueAmount)}*`);
  }

  if (bill.companySnapshot?.phone) {
    lines.push('');
    lines.push(`Contact: ${bill.companySnapshot.phone}`);
  }

  return lines.join('\n');
}

function parsePngDataUrl(dataUrl) {
  const match = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    const error = new Error('Bill image format is invalid');
    error.statusCode = 400;
    throw error;
  }

  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], 'base64'),
  };
}

function translateMetaError(metaError, statusCode) {
  const code = metaError?.code;
  const rawMessage = metaError?.error_data?.details || metaError?.message || 'WhatsApp API request failed';

  if (code === 131030) {
    const error = new Error(
      'Recipient phone number is not in your Meta test allowlist. Add it under "To -> Manage phone number list" in Meta API Setup.'
    );
    error.statusCode = 400;
    return error;
  }

  if (code === 131047) {
    const error = new Error(
      '24-hour WhatsApp test window is closed. Reply "Hi" once to your Meta test number on WhatsApp, or set WHATSAPP_TEMPLATE_NAME.'
    );
    error.statusCode = 400;
    return error;
  }

  if (code === 190) {
    const error = new Error(
      `WhatsApp access token expired or is invalid (${rawMessage}). Generate a fresh token in Meta API Setup and update WHATSAPP_TOKEN in server/.env.`
    );
    error.statusCode = 401;
    return error;
  }

  const error = new Error(rawMessage);
  error.statusCode = statusCode >= 400 && statusCode < 500 ? 400 : 502;
  return error;
}

async function uploadWhatsAppMedia({ config, imageDataUrl, filename, fetchImpl }) {
  const { mimeType, buffer } = parsePngDataUrl(imageDataUrl);
  const extension = mimeType === 'image/jpeg' || mimeType === 'image/jpg' ? 'jpg' : 'png';
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('file', new Blob([buffer], { type: mimeType }), `${filename}.${extension}`);

  const response = await fetchImpl(
    `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/media`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
      },
      body: form,
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.id) {
    throw translateMetaError(data.error, response.status);
  }

  return data.id;
}

async function sendWhatsAppBill({ bill, to = '', imageDataUrl = '', mode = '', fetchImpl = globalThis.fetch }) {
  const config = getWhatsAppConfig();
  if (!config.token || !config.phoneNumberId) {
    const error = new Error(
      'WhatsApp Cloud API is not configured yet. Add WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID to server/.env.'
    );
    error.statusCode = 503;
    throw error;
  }

  if (typeof fetchImpl !== 'function') {
    const error = new Error('Fetch API is unavailable in this Node runtime');
    error.statusCode = 500;
    throw error;
  }

  const resolvedInputPhone = to || config.testRecipient || bill?.customerPhoneSnapshot;
  const recipient = formatWhatsAppPhone(resolvedInputPhone);
  if (!recipient) {
    const error = new Error('A valid recipient phone number is required to send on WhatsApp');
    error.statusCode = 400;
    throw error;
  }

  const caption = buildBillWhatsAppText(bill);
  const requestedMode = String(mode || '').trim().toLowerCase();
  let payload;
  let deliveryMode;

  if (requestedMode === 'template' || (config.templateName && requestedMode !== 'text' && requestedMode !== 'image')) {
    const templateName = config.templateName || 'hello_world';
    deliveryMode = 'template';
    payload = {
      messaging_product: 'whatsapp',
      to: recipient,
      type: 'template',
      template: {
        name: templateName,
        language: { code: templateName === 'hello_world' ? 'en_US' : config.templateLanguage },
      },
    };
  } else if (imageDataUrl && requestedMode !== 'text') {
    const safeBillNumber = String(bill?.billNumber || 'bill').replace(/[^a-zA-Z0-9_-]+/g, '-');
    const mediaId = await uploadWhatsAppMedia({
      config,
      imageDataUrl,
      filename: safeBillNumber,
      fetchImpl,
    });
    deliveryMode = 'image';
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'image',
      image: {
        id: mediaId,
        caption: caption.slice(0, 1024),
      },
    };
  } else {
    deliveryMode = 'text';
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'text',
      text: {
        preview_url: false,
        body: caption,
      },
    };
  }

  const response = await fetchImpl(
    `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw translateMetaError(data.error, response.status);
  }

  return {
    messageId: data.messages?.[0]?.id || '',
    to: recipient,
    mode: deliveryMode,
  };
}

module.exports = {
  buildBillWhatsAppText,
  formatWhatsAppPhone,
  getWhatsAppConfig,
  isWhatsAppConfigured,
  sendWhatsAppBill,
};
