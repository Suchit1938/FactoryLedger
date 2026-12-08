import React from 'react';
import useEscapeKey from '../hooks/useEscapeKey.js';

function ConfirmDialog({ actionLabel, isBusy, message, onCancel, onConfirm, title }) {
  useEscapeKey(onCancel, !isBusy);

  return (
    <div className="modal-backdrop">
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <div>
          <span className="detail-eyebrow">Confirm action</span>
          <h2 id="confirm-title">{title}</h2>
          <p>{message}</p>
        </div>
        <div className="form-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Keep active
          </button>
          <button className="btn-danger-soft" disabled={isBusy} type="button" onClick={onConfirm}>
            {isBusy ? 'Working...' : actionLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

export default ConfirmDialog;
