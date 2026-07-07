import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const ToastContext = createContext(null);

const toastIcons = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const toastTitles = {
  success: 'Success',
  error: 'Action failed',
  warning: 'Check details',
  info: 'Updated',
};

function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((toast) => {
    const id = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
    const nextToast = {
      id,
      type: toast.type || 'info',
      title: toast.title,
      message: toast.message,
    };

    setToasts((current) => [nextToast, ...current].slice(0, 5));
    window.setTimeout(() => dismiss(id), toast.duration || 4200);
    return id;
  }, [dismiss]);

  const value = useMemo(() => ({
    dismiss,
    toast: showToast,
    success: (message, options = {}) => showToast({ ...options, message, type: 'success' }),
    error: (message, options = {}) => showToast({ ...options, message, type: 'error' }),
    warning: (message, options = {}) => showToast({ ...options, message, type: 'warning' }),
    info: (message, options = {}) => showToast({ ...options, message, type: 'info' }),
  }), [dismiss, showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-relevant="additions removals">
        {toasts.map((toast) => {
          const Icon = toastIcons[toast.type] || Info;
          const title = toast.title || toastTitles[toast.type] || toastTitles.info;

          return (
            <section className={`toast toast-${toast.type}`} key={toast.id} role="status">
              <span className="toast-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={2.5} />
              </span>
              <div>
                <strong>{title}</strong>
                <p>{toast.message}</p>
              </div>
              <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification">
                <X size={16} />
              </button>
            </section>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error('useToast must be used inside ToastProvider');
  }

  return context;
}

export default ToastProvider;
