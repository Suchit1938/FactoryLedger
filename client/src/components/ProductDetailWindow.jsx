import React from 'react';
import { X } from 'lucide-react';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { formatVarietyLabel } from '../utils/productHelpers.js';
import { formatMoney as formatNumber, formatRate as formatBaseRate } from '../utils/formatters.js';

const formatRate = (value) => formatBaseRate(value, 4);

function ProductDetailWindow({ detail, isLoading, onClose, onEdit, onStockIn }) {
  useEscapeKey(onClose);

  const product = detail?.product;
  const movements = detail?.movements || [];

  if (isLoading || !product) {
    return (
      <section className="workspace-panel product-detail-window">
        <div className="detail-header">
          <div>
            <span className="detail-eyebrow">Product details</span>
            <h2>Loading product...</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close" title="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="empty-copy">Loading product details and stock movement...</p>
      </section>
    );
  }

  return (
    <section className="workspace-panel product-detail-window">
      <div className="detail-header">
        <div>
          <span className="detail-eyebrow">Product details</span>
          <span className={product.isActive ? 'status-pill success' : 'status-pill muted'}>
            {product.isActive ? 'Active' : 'Inactive'}
          </span>
          <h2>{product.name}</h2>
          <p>{product.categoryLabel}{product.variety ? ` / ${formatVarietyLabel(product.variety)}` : ''}</p>
        </div>
        <button className="icon-button" type="button" onClick={onClose} aria-label="Close" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="customer-ledger-summary product-summary-3">
        <div>
          <span>Current stock</span>
          <strong className={product.isLowStock ? 'amount-due' : ''}>{formatNumber(product.currentStock)}</strong>
        </div>
        <div>
          <span>Low threshold</span>
          <strong>{formatNumber(product.lowStockThreshold)}</strong>
        </div>
        <div>
          <span>Base rate (per piece)</span>
          <strong>{formatRate(product.rate)}</strong>
        </div>
      </div>

      <div className="quick-actions">
        <button type="button" onClick={() => onStockIn(product)}>
          Adjust stock
        </button>
        <button type="button" onClick={() => onEdit(product)}>
          Edit product
        </button>
      </div>

      <div className="ledger-section">
        <div className="table-header-row">
          <h2>Stock movement</h2>
          <span>{movements.length} recent</span>
        </div>

        {movements.length === 0 ? (
          <p className="empty-copy">No stock movement found for this product yet.</p>
        ) : (
          <div className="table-shell customer-ledger-table-shell">
            <table className="customer-ledger-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Previous</th>
                  <th>New</th>
                  <th>Reason</th>
                  <th>Party</th>
                  <th>Buying Rate</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{new Date(movement.createdAt).toLocaleDateString('en-IN')}</td>
                    <td>
                      <span className={movement.type === 'in' ? 'status-pill success' : 'status-pill warning'}>
                        {movement.type}
                      </span>
                    </td>
                    <td>{formatNumber(movement.quantity)}</td>
                    <td>{formatNumber(movement.previousStock)}</td>
                    <td>{formatNumber(movement.newStock)}</td>
                    <td className="text-capitalize">{movement.reason}</td>
                    <td>{movement.partyName || '-'}</td>
                    <td>
                      {movement.buyingRate != null
                        ? `${formatRate(movement.buyingRate)}${movement.buyingRateMode ? ` / ${movement.buyingRateMode}` : ''}`
                        : '-'}
                    </td>
                    <td>{movement.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default ProductDetailWindow;
