import React from 'react';

export function FieldError({ message, id }) {
  if (!message) {
    return null;
  }

  return (
    <small className="field-error" id={id} role="alert">
      {message}
    </small>
  );
}

export function fieldProps(error, id, className = '') {
  return error
    ? {
        'aria-describedby': id,
        'aria-invalid': 'true',
        className: ['input-invalid', className].filter(Boolean).join(' '),
      }
    : className
      ? { className }
      : {};
}

export function touchedError(errors, touched, field) {
  return touched[field] ? errors[field] || '' : '';
}
