import React, { useRef, useState } from 'react';
import { Copy, Download, FileText, MessageCircle, Printer } from 'lucide-react';
import { useToast } from './ToastProvider.jsx';
import {
  copyBillImageToClipboard,
  downloadElementPdf,
  downloadElementPng,
  formatWhatsAppPhone,
  sanitizeExportFileName,
} from '../utils/billExport.js';
import {
  formatDate,
  formatMoney as money,
  formatPaymentAllocations,
  roundMoney,
} from '../utils/formatters.js';

const receiptModeLabels = {
  customer: {
    subtitle: 'Payment Receipt',
    ariaLabel: 'Printable payment receipt',
    partyLabel: 'Customer',
    partyNameField: 'customerNameSnapshot',
    partyPhoneField: 'customerPhoneSnapshot',
    allocationDocField: 'billNumberSnapshot',
    amountLabel: 'Amount received',
    remainingLabel: 'Remaining customer due',
    printToast: 'Opening print dialog for this payment receipt.',
  },
  supplier: {
    subtitle: 'Supplier Payment Voucher',
    ariaLabel: 'Printable supplier payment voucher',
    partyLabel: 'Supplier',
    partyNameField: 'supplierNameSnapshot',
    partyPhoneField: 'supplierPhoneSnapshot',
    allocationDocField: 'purchaseNumberSnapshot',
    amountLabel: 'Amount paid',
    remainingLabel: 'Remaining supplier payable',
    printToast: 'Opening print dialog for this supplier payment voucher.',
  },
};

function getReceiptLabels(partyType = 'customer') {
  return receiptModeLabels[partyType] || receiptModeLabels.customer;
}

function buildPaymentWhatsAppUrl({ companyName, partyType = 'customer', payment, remainingDue }) {
  const labels = getReceiptLabels(partyType);
  const phone = formatWhatsAppPhone(payment?.[labels.partyPhoneField]);
  const allocations = formatPaymentAllocations(payment, labels.allocationDocField);
  const discountAmount = Number(payment?.discountAmount || 0);

  const lines = [
    `*${companyName || 'FactoryLedger'}*`,
    `${labels.subtitle}${payment?.status === 'reversed' ? ' [REVERSED]' : ''}`,
    `${labels.partyLabel}: ${payment?.[labels.partyNameField] || '-'}`,
    `${labels.amountLabel}: Rs ${money(payment?.amount)}`,
  ];

  if (discountAmount > 0) {
    lines.push(`Settlement discount: Rs ${money(discountAmount)}`);
  }

  lines.push(`Method: ${String(payment?.method || 'cash').toUpperCase()}`);
  lines.push(`Applied to: ${allocations}`);

  if (remainingDue != null) {
    lines.push(`${labels.remainingLabel}: Rs ${money(remainingDue)}`);
  }

  if (payment?.status === 'reversed' && payment?.reverseReason) {
    lines.push(`Reverse reason: ${payment.reverseReason}`);
  }

  lines.push(`Date: ${formatDate(payment?.createdAt)}`);
  const text = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

const PartyPaymentReceipt = React.forwardRef(function PartyPaymentReceipt(
  { companyName = 'FactoryLedger', partyType = 'customer', payment, remainingDue },
  ref
) {
  if (!payment) {
    return null;
  }

  const labels = getReceiptLabels(partyType);
  const discountAmount = Number(payment.discountAmount || 0);
  const totalSettled = roundMoney(Number(payment.amount || 0) + discountAmount);
  const isReversed = payment.status === 'reversed';

  return (
    <section ref={ref} className="bill-slip payment-receipt" aria-label={labels.ariaLabel}>
      <div className="bill-slip-header">
        <div>
          <strong>{companyName || 'FactoryLedger'}</strong>
          <span>{labels.subtitle}</span>
        </div>
        <div>
          <strong>{money(payment.amount)}</strong>
          <span>{new Date(payment.createdAt).toLocaleString()}</span>
          {isReversed ? <span className="amount-due">Reversed</span> : null}
        </div>
      </div>

      <div className="bill-party">
        <span>{labels.partyLabel}</span>
        <strong>{payment[labels.partyNameField]}</strong>
        {payment[labels.partyPhoneField] ? <p>{payment[labels.partyPhoneField]}</p> : null}
      </div>

      {isReversed && payment.reverseReason ? (
        <div className="bill-party">
          <span>Reverse Reason</span>
          <p>{payment.reverseReason}</p>
        </div>
      ) : null}

      <div className="bill-totals">
        <span>{labels.amountLabel}</span>
        <strong>{money(payment.amount)}</strong>
        {discountAmount > 0 ? (
          <>
            <span>Settlement discount</span>
            <strong>{money(discountAmount)}</strong>
            <span>Total settled</span>
            <strong>{money(totalSettled)}</strong>
          </>
        ) : null}
        <span>Method</span>
        <strong className="text-capitalize">{payment.method}</strong>
        {remainingDue != null ? (
          <>
            <span>{labels.remainingLabel}</span>
            <strong>{money(remainingDue)}</strong>
          </>
        ) : null}
      </div>

      <div className="bill-party">
        <span>Applied to</span>
        <p>{formatPaymentAllocations(payment, labels.allocationDocField)}</p>
      </div>

      {payment.note ? <p className="bill-footer-note">{payment.note}</p> : null}
    </section>
  );
});

function PaymentReceiptViewer({
  companyName = 'FactoryLedger',
  extraActions = null,
  partyType = 'customer',
  payment,
  remainingDue = null,
}) {
  const toast = useToast();
  const receiptRef = useRef(null);
  const [busyAction, setBusyAction] = useState('');

  if (!payment) {
    return null;
  }

  const labels = getReceiptLabels(partyType);
  const partyName = payment[labels.partyNameField] || partyType;
  const datePart = payment.createdAt ? new Date(payment.createdAt).toISOString().slice(0, 10) : 'receipt';
  const fileBaseName = sanitizeExportFileName(`${partyName}-receipt-${datePart}`, 'payment-receipt');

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
      toast.error(error?.message || 'Unable to export receipt');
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
      await copyBillImageToClipboard(receiptRef.current);
      imageCopied = true;
    } catch (_error) {
      imageCopied = false;
    }

    const url = buildPaymentWhatsAppUrl({ companyName, partyType, payment, remainingDue });
    window.open(url, '_blank', 'noopener,noreferrer');

    if (imageCopied) {
      toast.success('Receipt image copied too — press Ctrl+V in WhatsApp to attach it.');
    } else {
      toast.info('Opening WhatsApp with payment receipt.');
    }

    setBusyAction('');
  }

  return (
    <div className="bill-viewer-stack">
      <div className="quick-actions payment-receipt-actions">
        <button
          className="btn-with-icon"
          disabled={Boolean(busyAction)}
          type="button"
          onClick={() =>
            runExport(
              'pdf',
              () => downloadElementPdf(receiptRef.current, fileBaseName),
              'Receipt PDF downloaded.'
            )
          }
        >
          <FileText size={16} aria-hidden="true" />
          {busyAction === 'pdf' ? 'Creating PDF...' : 'Download PDF'}
        </button>

        <button
          className="secondary-button btn-with-icon"
          disabled={Boolean(busyAction)}
          type="button"
          onClick={() =>
            runExport(
              'png',
              () => downloadElementPng(receiptRef.current, fileBaseName),
              'Receipt image downloaded.'
            )
          }
        >
          <Download size={16} aria-hidden="true" />
          {busyAction === 'png' ? 'Creating Image...' : 'Download Image'}
        </button>

        <button
          className="secondary-button btn-with-icon"
          disabled={Boolean(busyAction)}
          type="button"
          onClick={() =>
            runExport(
              'copy',
              () => copyBillImageToClipboard(receiptRef.current),
              'Receipt image copied — paste in WhatsApp.'
            )
          }
        >
          <Copy size={16} aria-hidden="true" />
          {busyAction === 'copy' ? 'Copying...' : 'Copy Image'}
        </button>

        <button
          className="secondary-button btn-with-icon"
          disabled={Boolean(busyAction)}
          type="button"
          onClick={handleWhatsAppSend}
        >
          <MessageCircle size={16} aria-hidden="true" />
          WhatsApp
        </button>

        <button
          className="secondary-button btn-with-icon"
          type="button"
          onClick={() => {
            toast.info(labels.printToast);
            window.print();
          }}
        >
          <Printer size={16} aria-hidden="true" />
          Print / Save PDF
        </button>

        {extraActions}
      </div>

      <PartyPaymentReceipt
        ref={receiptRef}
        companyName={companyName}
        partyType={partyType}
        payment={payment}
        remainingDue={remainingDue}
      />
    </div>
  );
}

export default PaymentReceiptViewer;
