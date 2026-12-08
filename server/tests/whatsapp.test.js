const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildBillWhatsAppText,
  formatWhatsAppPhone,
  getWhatsAppConfig,
  isWhatsAppConfigured,
  sendWhatsAppBill,
} = require('../src/services/whatsappService');

function withWhatsAppEnv(overrides, fn) {
  const keys = [
    'NODE_ENV',
    'WHATSAPP_TOKEN',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_API_VERSION',
    'WHATSAPP_TEMPLATE_NAME',
    'WHATSAPP_TEMPLATE_LANGUAGE',
    'WHATSAPP_TEST_RECIPIENT',
    'WHATSAPP_AUTO_SEND',
  ];
  const previous = {};
  for (const key of keys) {
    previous[key] = process.env[key];
    delete process.env[key];
  }
  process.env.NODE_ENV = 'test';
  Object.assign(process.env, overrides);

  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const key of keys) {
        if (previous[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previous[key];
        }
      }
    });
}

const sampleBill = {
  id: 'b1',
  billNumber: 'FL-00042',
  customerNameSnapshot: 'Mahadev Traders',
  customerPhoneSnapshot: '9876543210',
  companySnapshot: {
    companyName: 'Shreeji Paper Cups',
    phone: '9820012345',
  },
  items: [
    {
      productNameSnapshot: 'Paper Cup',
      varietySnapshot: '55ml',
      quantity: 5,
      packetCountPerCartonSnapshot: 30,
      lineTotal: 5700,
    },
  ],
  subtotal: 5700,
  discount: 0,
  tax: 0,
  total: 5700,
  paidAmount: 2000,
  dueAmount: 3700,
  createdAt: '2026-12-08T10:00:00.000Z',
};

test('formatWhatsAppPhone normalizes Indian and E.164 numbers', () => {
  assert.equal(formatWhatsAppPhone('9876543210'), '919876543210');
  assert.equal(formatWhatsAppPhone('098765 43210'), '919876543210');
  assert.equal(formatWhatsAppPhone('+91 98765-43210'), '919876543210');
  assert.equal(formatWhatsAppPhone('+1 415 555 2671'), '14155552671');
  assert.equal(formatWhatsAppPhone('12345'), '');
});

test('buildBillWhatsAppText includes bill totals and company details', () => {
  const text = buildBillWhatsAppText(sampleBill);
  assert.match(text, /\*Shreeji Paper Cups\*/);
  assert.match(text, /FL-00042/);
  assert.match(text, /Mahadev Traders/);
  assert.match(text, /Paper Cup 55ml: 5 ctn x 30 pkt/);
  assert.match(text, /\*Total: ₹5,700\.00\*/);
  assert.match(text, /\*Balance Due: ₹3,700\.00\*/);
});

test('sendWhatsAppBill throws 503 when credentials are missing', async () => {
  await withWhatsAppEnv({}, async () => {
    assert.equal(isWhatsAppConfigured(), false);
    assert.equal(getWhatsAppConfig().autoSendOnCreate, true);
    await assert.rejects(
      () => sendWhatsAppBill({ bill: sampleBill }),
      (error) => error.statusCode === 503 && /not configured/i.test(error.message)
    );
  });

  await withWhatsAppEnv({ WHATSAPP_AUTO_SEND: 'false' }, async () => {
    assert.equal(getWhatsAppConfig().autoSendOnCreate, false);
  });
});

test('sendWhatsAppBill sends text message to normalized customer phone', async () => {
  const requests = [];
  const fakeFetch = async (url, options) => {
    requests.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: 'wamid.test123' }] }),
    };
  };

  await withWhatsAppEnv(
    {
      WHATSAPP_TOKEN: 'test-token',
      WHATSAPP_PHONE_NUMBER_ID: '123456789',
    },
    async () => {
      assert.equal(isWhatsAppConfigured(), true);
      const result = await sendWhatsAppBill({ bill: sampleBill, fetchImpl: fakeFetch });

      assert.equal(result.messageId, 'wamid.test123');
      assert.equal(result.to, '919876543210');
      assert.equal(result.mode, 'text');
      assert.equal(requests.length, 1);
      assert.equal(requests[0].url, 'https://graph.facebook.com/v21.0/123456789/messages');

      const body = JSON.parse(requests[0].options.body);
      assert.equal(body.to, '919876543210');
      assert.equal(body.type, 'text');
      assert.match(body.text.body, /FL-00042/);
    }
  );
});

test('sendWhatsAppBill uploads PNG media and sends image message when imageDataUrl is provided', async () => {
  const requests = [];
  const fakeFetch = async (url, options) => {
    requests.push({ url, options });
    if (url.endsWith('/media')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'media-999' }),
      };
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: 'wamid.img123' }] }),
    };
  };

  const tinyPngDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  await withWhatsAppEnv(
    {
      WHATSAPP_TOKEN: 'test-token',
      WHATSAPP_PHONE_NUMBER_ID: '123456789',
    },
    async () => {
      const result = await sendWhatsAppBill({
        bill: sampleBill,
        to: '9123456780',
        imageDataUrl: tinyPngDataUrl,
        fetchImpl: fakeFetch,
      });

      assert.equal(result.messageId, 'wamid.img123');
      assert.equal(result.to, '919123456780');
      assert.equal(result.mode, 'image');
      assert.equal(requests.length, 2);
      assert.equal(requests[0].url, 'https://graph.facebook.com/v21.0/123456789/media');
      assert.equal(requests[1].url, 'https://graph.facebook.com/v21.0/123456789/messages');

      const body = JSON.parse(requests[1].options.body);
      assert.equal(body.type, 'image');
      assert.equal(body.image.id, 'media-999');
      assert.match(body.image.caption, /FL-00042/);
    }
  );
});

test('sendWhatsAppBill translates Meta sandbox and 24-hour window errors clearly', async () => {
  const sandboxBlockedFetch = async () => ({
    ok: false,
    status: 400,
    json: async () => ({ error: { code: 131030, message: 'Recipient phone number not in allowed list' } }),
  });

  const windowClosedFetch = async () => ({
    ok: false,
    status: 400,
    json: async () => ({ error: { code: 131047, message: 'Re-engagement message' } }),
  });

  await withWhatsAppEnv(
    {
      WHATSAPP_TOKEN: 'test-token',
      WHATSAPP_PHONE_NUMBER_ID: '123456789',
    },
    async () => {
      await assert.rejects(
        () => sendWhatsAppBill({ bill: sampleBill, fetchImpl: sandboxBlockedFetch }),
        (error) => error.statusCode === 400 && /allowlist/i.test(error.message)
      );

      await assert.rejects(
        () => sendWhatsAppBill({ bill: sampleBill, fetchImpl: windowClosedFetch }),
        (error) => error.statusCode === 400 && /24-hour/i.test(error.message)
      );
    }
  );
});
