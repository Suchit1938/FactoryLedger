import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, ExternalLink, FileText, MessageCircle, Printer } from 'lucide-react';
import { billApi } from '../services/api.js';
import BillSlip from './BillSlip.jsx';
import CustomerBillSlip from './CustomerBillSlip.jsx';
import { useToast } from './ToastProvider.jsx';
import {
  buildWhatsAppShareUrl,
  copyBillImageToClipboard,
  downloadBillPdf,
  downloadBillPng,
  exportElementToPngDataUrl,
} from '../utils/billExport.js';

function BillSlipViewer({ bill, extraActions = null, beforeSlip = null, autoSendKey = '' }) {
  const toast = useToast();
  const slipRef = useRef(null);
  const autoSentKeyRef = useRef('');
  const [slipMode, setSlipMode] = useState('customer');
  const [busyAction, setBusyAction] = useState('');
  const [whatsappConfigured, setWhatsappConfigured] = useState(false);
  const [recipientPhone, setRecipientPhone] = useState(bill?.customerPhoneSnapshot || '');

  useEffect(() => {
    setRecipientPhone(bill?.customerPhoneSnapshot || '');
  }, [bill?.id, bill?.customerPhoneSnapshot]);

  useEffect(() => {
    let active = true;

    async function loadWhatsAppStatus() {
      if (typeof billApi?.whatsappStatus !== 'function') {
        return;
      }

      try {
        const status = await billApi.whatsappStatus();
        if (active) {
          setWhatsappConfigured(Boolean(status?.configured));
        }
      } catch (_error) {
        if (active) {
          setWhatsappConfigured(false);
        }
      }
    }

    loadWhatsAppStatus();

    return () => {
      active = false;
    };
  }, []);

  async function sendViaWhatsAppApi(targetPhone) {
    if (typeof billApi?.sendWhatsApp !== 'function' || !bill?.id) {
      return false;
    }

    setBusyAction('whatsapp');
    try {
      let imageDataUrl = '';
      try {
        imageDataUrl = await exportElementToPngDataUrl(slipRef.current);
      } catch (_error) {
        imageDataUrl = '';
      }

      const result = await billApi.sendWhatsApp(bill.id, {
        to: String(targetPhone || '').trim(),
        imageDataUrl,
      });
      toast.success(result?.message || 'Bill sent via WhatsApp.');
      return true;
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.message || 'Unable to send bill on WhatsApp';
      toast.error(apiMessage);
      return false;
    } finally {
      setBusyAction('');
    }
  }

  useEffect(() => {
    if (
      !autoSendKey ||
      !whatsappConfigured ||
      !bill?.id ||
      autoSentKeyRef.current === autoSendKey
    ) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      if (autoSentKeyRef.current === autoSendKey) {
        return;
      }
      autoSentKeyRef.current = autoSendKey;
      sendViaWhatsAppApi(bill.customerPhoneSnapshot || recipientPhone);
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [autoSendKey, whatsappConfigured, bill?.id]);

  if (!bill) {
    return null;
  }

  async function runExport(actionKey, handler, successMessage) {
    if (busyAction) {
      return;
    }

    setBusyAction(actionKey);
    try {
      await handler();
      if (successMessage) {
        toast.success(successMessage);
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to export bill');
    } finally {
      setBusyAction('');
    }
  }

  async function handleManualWhatsAppShare() {
    let imageCopied = false;

    try {
      await copyBillImageToClipboard(slipRef.current);
      imageCopied = true;
    } catch (_error) {
      imageCopied = false;
    }

    const url = buildWhatsAppShareUrl({
      ...bill,
      customerPhoneSnapshot: recipientPhone || bill.customerPhoneSnapshot,
    });
    window.open(url, '_blank', 'noopener,noreferrer');

    if (imageCopied) {
      toast.success('Bill image copied too — press Ctrl+V in WhatsApp to attach it.');
    } else {
      toast.info('Opening WhatsApp with bill summary.');
    }
  }

  async function handleWhatsAppSend() {
    if (busyAction) {
      return;
    }

    if (whatsappConfigured && typeof billApi?.sendWhatsApp === 'function' && bill.id) {
      await sendViaWhatsAppApi(recipientPhone);
      return;
    }

    setBusyAction('whatsapp');
    try {
      await handleManualWhatsAppShare();
    } finally {
      setBusyAction('');
    }
  }

  return (
    <div className="bill-viewer-stack">
      <div className="bill-viewer-toolbar">
        <div className="slip-mode-toggle" role="group" aria-label="Bill slip format">
          <button
            className={slipMode === 'customer' ? 'slip-mode-btn active' : 'slip-mode-btn'}
            type="button"
            onClick={() => setSlipMode('customer')}
          >
            Customer Slip
          </button>
          <button
            className={slipMode === 'detailed' ? 'slip-mode-btn active' : 'slip-mode-btn'}
            type="button"
            onClick={() => setSlipMode('detailed')}
          >
            Detailed Slip
          </button>
        </div>

        <div className="quick-actions bill-share-actions">
          <button
            className="btn-with-icon"
            disabled={Boolean(busyAction)}
            type="button"
            onClick={() =>
              runExport(
                'pdf',
                () => downloadBillPdf(slipRef.current, bill),
                'Custom PDF downloaded.'
              )
            }
          >
            <FileText size={16} aria-hidden="true" />
            {busyAction === 'pdf' ? 'Creating PDF...' : 'Download PDF'}
          </button>

          <button
            className="btn-with-icon"
            disabled={Boolean(busyAction)}
            type="button"
            onClick={() =>
              runExport(
                'png',
                () => downloadBillPng(slipRef.current, bill),
                'Bill image downloaded.'
              )
            }
          >
            <Download size={16} aria-hidden="true" />
            {busyAction === 'png' ? 'Creating Image...' : 'Download Image'}
          </button>

          <button
            className="btn-with-icon"
            disabled={Boolean(busyAction)}
            type="button"
            onClick={() =>
              runExport(
                'copy',
                () => copyBillImageToClipboard(slipRef.current),
                'Bill image copied! Paste in WhatsApp with Ctrl+V.'
              )
            }
          >
            <Copy size={16} aria-hidden="true" />
            {busyAction === 'copy' ? 'Copying...' : 'Copy Image'}
          </button>

          <button
            className="btn-with-icon"
            disabled={Boolean(busyAction)}
            type="button"
            onClick={handleWhatsAppSend}
          >
            <MessageCircle size={16} aria-hidden="true" />
            {busyAction === 'whatsapp' ? 'Sending...' : 'WhatsApp'}
          </button>

          <button
            className="btn-with-icon"
            type="button"
            onClick={() => {
              toast.info('Opening print dialog for this bill.');
              window.print();
            }}
          >
            <Printer size={16} aria-hidden="true" />
            Print
          </button>

          {extraActions}
        </div>

        {whatsappConfigured ? (
          <div className="whatsapp-api-bar print-hidden">
            <span className="whatsapp-api-badge">API Ready</span>
            <label className="whatsapp-api-recipient">
              <span>Send to</span>
              <input
                aria-label="Recipient phone number"
                placeholder="Customer or test phone (e.g. 9876543210)"
                type="tel"
                value={recipientPhone}
                onChange={(event) => setRecipientPhone(event.target.value)}
              />
            </label>
            <button
              className="btn-with-icon whatsapp-manual-link"
              disabled={Boolean(busyAction)}
              type="button"
              onClick={() => runExport('manual-share', handleManualWhatsAppShare)}
            >
              <ExternalLink size={14} aria-hidden="true" />
              Manual Link
            </button>
          </div>
        ) : null}
      </div>

      {beforeSlip}

      {slipMode === 'customer' ? (
        <CustomerBillSlip ref={slipRef} bill={bill} />
      ) : (
        <BillSlip ref={slipRef} bill={bill} />
      )}
    </div>
  );
}

export default BillSlipViewer;
