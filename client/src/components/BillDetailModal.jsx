import React from 'react';
import { X } from 'lucide-react';
import useEscapeKey from '../hooks/useEscapeKey.js';
import BillSlipViewer from './BillSlipViewer.jsx';

function BillDetailModal({ bill, onClose, extraActions = null, beforeSlip = null }) {
  useEscapeKey(onClose, Boolean(bill));

  if (!bill) {
    return null;
  }

  return (
    <div className="modal-backdrop">
      <div className="customer-detail-modal">
        <section className="workspace-panel detail-panel">
          <div className="detail-header">
            <div>
              <span className="detail-eyebrow">Bill detail</span>
              <h2>{bill.billNumber}</h2>
              <p>
                {bill.customerNameSnapshot}
                {bill.customerPhoneSnapshot ? ` / ${bill.customerPhoneSnapshot}` : ''}
              </p>
            </div>
            <button className="icon-button" type="button" onClick={onClose} aria-label="Close" title="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <BillSlipViewer
            bill={bill}
            extraActions={extraActions}
            beforeSlip={beforeSlip}
          />
        </section>
      </div>
    </div>
  );
}

export default BillDetailModal;
