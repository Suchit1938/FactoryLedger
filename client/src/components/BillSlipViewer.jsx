import React, { useRef, useState } from 'react';
import { Copy, Download, FileText, MessageCircle, Printer } from 'lucide-react';
import BillSlip from './BillSlip.jsx';
import CustomerBillSlip from './CustomerBillSlip.jsx';
import { useToast } from './ToastProvider.jsx';
import {
  buildWhatsAppShareUrl,
  copyBillImageToClipboard,
  downloadBillPdf,
  downloadBillPng,
} from '../utils/billExport.js';

function BillSlipViewer({ bill, extraActions = null, beforeSlip = null }) {
  const toast = useToast();
  const slipRef = useRef(null);
  const [slipMode, setSlipMode] = useState('customer');
  const [busyAction, setBusyAction] = useState('');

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

  async function handleWhatsAppSend() {
    if (busyAction) {
      return;
    }

    setBusyAction('whatsapp');
    let imageCopied = false;

    try {
      await copyBillImageToClipboard(slipRef.current);
      imageCopied = true;
    } catch (_error) {
      imageCopied = false;
    }

    const url = buildWhatsAppShareUrl(bill);
    window.open(url, '_blank', 'noopener,noreferrer');

    if (imageCopied) {
      toast.success('Bill image copied too — press Ctrl+V in WhatsApp to attach it.');
    } else {
      toast.info('Opening WhatsApp with bill summary.');
    }

    setBusyAction('');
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
            WhatsApp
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
