import React from 'react';
import { Printer, X } from 'lucide-react';
import useEscapeKey from '../hooks/useEscapeKey.js';
import PurchaseSlip from './PurchaseSlip.jsx';
import { useToast } from './ToastProvider.jsx';

function PurchaseDetailModal({ purchase, companyName = 'FactoryLedger', onClose, extraActions = null, beforeSlip = null }) {
  const toast = useToast();
  useEscapeKey(onClose, Boolean(purchase));

  if (!purchase) {
    return null;
  }

  return (
    <div className="modal-backdrop">
      <div className="customer-detail-modal">
        <section className="workspace-panel detail-panel">
          <div className="detail-header">
            <div>
              <span className="detail-eyebrow">Purchase detail</span>
              <h2>{purchase.purchaseNumber}</h2>
              <p>
                {purchase.supplierNameSnapshot}
                {purchase.supplierPhoneSnapshot ? ` / ${purchase.supplierPhoneSnapshot}` : ''}
              </p>
            </div>
            <button className="icon-button" type="button" onClick={onClose} aria-label="Close" title="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="quick-actions purchase-modal-actions">
            <button
              className="btn-with-icon"
              type="button"
              onClick={() => {
                toast.info('Opening print dialog for this purchase.');
                window.print();
              }}
            >
              <Printer size={16} aria-hidden="true" />
              Print / PDF
            </button>
            {extraActions}
          </div>

          {beforeSlip}

          <PurchaseSlip purchase={purchase} companyName={companyName} />
        </section>
      </div>
    </div>
  );
}

export default PurchaseDetailModal;
