import React from 'react';
import { formatDate, formatMoney as money } from '../utils/formatters.js';
import {
  formatCustomerSlipLineSpec,
  groupBillItemsForCustomerSlip,
} from '../utils/billHelpers.js';

const CustomerBillSlip = React.forwardRef(function CustomerBillSlip({ bill }, ref) {
  if (!bill) {
    return null;
  }

  const company = bill.companySnapshot || {};
  const groups = groupBillItemsForCustomerSlip(bill.items || []);
  const hasAdjustments = Number(bill.discount || 0) > 0 || Number(bill.tax || 0) > 0;

  return (
    <section ref={ref} className="customer-bill-slip" aria-label="Printable bill slip">
      <div className="customer-bill-shree">श्री</div>
      <div className="customer-bill-company">
        <strong>{company.companyName || 'FactoryLedger'}</strong>
        {bill.status === 'cancelled' ? (
          <span className="customer-bill-cancelled">Cancelled</span>
        ) : null}
      </div>

      <div className="customer-bill-meta">
        <div>
          <span className="customer-bill-label">Party:</span>{' '}
          <strong>{bill.customerNameSnapshot}</strong>
        </div>
        <div>
          <span className="customer-bill-label">Date:</span>{' '}
          <strong>{formatDate(bill.createdAt)}</strong>
        </div>
      </div>

      {bill.cancelReason ? (
        <div className="customer-bill-note">
          <span>Cancel Reason: </span>
          {bill.cancelReason}
        </div>
      ) : null}

      <div className="customer-bill-groups">
        {groups.map((group) => (
          <div key={group.heading} className="customer-bill-group">
            <div className="customer-bill-product">{group.heading}</div>
            <div className="customer-bill-lines">
              {group.items.map((item, idx) => (
                <div
                  key={`${group.heading}-${item.product || idx}-${idx}`}
                  className="customer-bill-line"
                >
                  <span className="customer-bill-spec">{formatCustomerSlipLineSpec(item)}</span>
                  <strong className="customer-bill-amount">{money(item.lineTotal)}</strong>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="customer-bill-totals">
        {hasAdjustments ? (
          <>
            <div className="customer-bill-total-row">
              <span>Subtotal</span>
              <span>{money(bill.subtotal)}</span>
            </div>
            {Number(bill.discount || 0) > 0 ? (
              <div className="customer-bill-total-row">
                <span>Discount</span>
                <span>-{money(bill.discount)}</span>
              </div>
            ) : null}
            {Number(bill.tax || 0) > 0 ? (
              <div className="customer-bill-total-row">
                <span>Tax</span>
                <span>{money(bill.tax)}</span>
              </div>
            ) : null}
          </>
        ) : null}
        <div className="customer-bill-total-row customer-bill-grand-total">
          <strong>Total</strong>
          <strong>{money(bill.total)}</strong>
        </div>
      </div>

      {company.upiId ? <p className="customer-bill-note">UPI: {company.upiId}</p> : null}
      {bill.note ? <p className="customer-bill-note">{bill.note}</p> : null}
    </section>
  );
});

export default CustomerBillSlip;
