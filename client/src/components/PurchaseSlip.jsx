import React from 'react';
import { formatDate, formatMoney as money } from '../utils/formatters.js';

function PurchaseSlip({ purchase, companyName = 'FactoryLedger', paidLabel = 'Paid', dueLabel = 'Due' }) {
  if (!purchase) {
    return null;
  }

  return (
    <section className="bill-slip" aria-label="Printable purchase slip">
      <div className="bill-slip-header">
        <div>
          <strong>{companyName || 'FactoryLedger'}</strong>
          <span>Stock Purchase Slip</span>
        </div>
        <div>
          <strong>{purchase.purchaseNumber}</strong>
          <span>{formatDate(purchase.createdAt)}</span>
          {purchase.status === 'cancelled' ? <span className="amount-due">Cancelled</span> : null}
        </div>
      </div>

      <div className="bill-party">
        <span>Supplier / Party</span>
        <strong>{purchase.supplierNameSnapshot}</strong>
        {purchase.supplierPhoneSnapshot ? <p>{purchase.supplierPhoneSnapshot}</p> : null}
        {purchase.supplierBillNumber ? <p>Party Bill: {purchase.supplierBillNumber}</p> : null}
      </div>

      {purchase.cancelReason ? (
        <div className="bill-party">
          <span>Cancel Reason</span>
          <p>{purchase.cancelReason}</p>
        </div>
      ) : null}

      <div className="slip-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Cartons</th>
              <th>Buying Rate</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {purchase.items.map((item, index) => (
              <tr key={`${item.product}-${item.rateModeSnapshot}-${index}`}>
                <td>{item.productNameSnapshot}</td>
                <td>{money(item.quantity)}</td>
                <td>
                  {Number(item.rateSnapshot).toLocaleString('en-IN', { maximumFractionDigits: 4 })} /{' '}
                  {item.rateModeSnapshot}
                </td>
                <td>{money(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bill-totals">
        <span>Subtotal</span>
        <strong>{money(purchase.subtotal)}</strong>
        <span>Discount</span>
        <strong>{money(purchase.discount)}</strong>
        <span>Tax</span>
        <strong>{money(purchase.tax)}</strong>
        <span>Total</span>
        <strong>{money(purchase.total)}</strong>
        <span>{paidLabel}</span>
        <strong>{money(purchase.paidAmount)}</strong>
        <span>{dueLabel}</span>
        <strong>{money(purchase.dueAmount)}</strong>
      </div>

      {purchase.note ? <p className="bill-footer-note">{purchase.note}</p> : null}
    </section>
  );
}

export default PurchaseSlip;
