import React from 'react';
import { formatMoney as money } from '../utils/formatters.js';

const BillSlip = React.forwardRef(function BillSlip({ bill }, ref) {
  if (!bill) {
    return null;
  }

  const company = bill.companySnapshot || {};

  return (
    <section ref={ref} className="bill-slip" aria-label="Printable bill slip">
      <div className="bill-slip-header">
        <div className="bill-brand-line">
          {company.logoUrl ? <img alt="" src={company.logoUrl} /> : null}
          <div>
            <strong>{company.companyName || 'FactoryLedger'}</strong>
            <span>{company.billTitle || 'Paper Tea Cup Bill'}</span>
            {company.phone ? <span>{company.phone}</span> : null}
          </div>
        </div>
        <div>
          <strong>{bill.billNumber}</strong>
          <span>{new Date(bill.createdAt).toLocaleString()}</span>
          {bill.status === 'cancelled' ? <span className="amount-due">Cancelled</span> : null}
        </div>
      </div>

      {company.address ? (
        <div className="bill-party">
          <span>Company Address</span>
          <p>{company.address}</p>
        </div>
      ) : null}

      <div className="bill-party">
        <span>Customer</span>
        <strong>{bill.customerNameSnapshot}</strong>
        <p>{bill.customerPhoneSnapshot}</p>
      </div>

      {bill.cancelReason ? (
        <div className="bill-party">
          <span>Cancel Reason</span>
          <p>{bill.cancelReason}</p>
        </div>
      ) : null}

      <div className="slip-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Pcs/Packet</th>
              <th>Rate</th>
              <th>Cartons</th>
              <th>Packets/Carton</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {bill.items.map((item, index) => (
              <tr key={`${item.product}-${item.unitSnapshot}-${index}`}>
                <td>{item.productNameSnapshot}</td>
                <td>{item.unitSnapshot || '-'}</td>
                <td>{money(item.rateSnapshot)} / {item.rateModeSnapshot === 'piece' ? 'piece' : 'packet'}</td>
                <td>{money(item.quantity)}</td>
                <td>{money(item.packetCountPerCartonSnapshot || 1)}</td>
                <td>{money(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bill-totals">
        <span>Subtotal</span>
        <strong>{money(bill.subtotal)}</strong>
        <span>Discount</span>
        <strong>{money(bill.discount)}</strong>
        <span>Tax</span>
        <strong>{money(bill.tax)}</strong>
        <span>Total</span>
        <strong>{money(bill.total)}</strong>
        <span>Paid</span>
        <strong>{money(bill.paidAmount)}</strong>
        <span>Due</span>
        <strong>{money(bill.dueAmount)}</strong>
      </div>

      {company.upiId || company.bankDetails ? (
        <div className="bill-party">
          <span>Payment Details</span>
          {company.upiId ? <strong>UPI: {company.upiId}</strong> : null}
          {company.bankDetails ? <p>{company.bankDetails}</p> : null}
        </div>
      ) : null}

      {company.footerNote ? <p className="bill-footer-note">{company.footerNote}</p> : null}
    </section>
  );
});

export default BillSlip;
