import { describe, expect, it } from 'vitest';
import * as validation from '../utils/validation.js';
import {
  DEFAULT_PAPER_CUP_NAME,
  emptyProductForm,
  formatProductDisplayName,
  nextProductFormForCategory,
  productCategoryOptions,
  validateProductFields,
} from '../utils/productHelpers.js';

describe('client validation helpers', () => {
  it('does not expose GST helpers', () => {
    expect('isValidGstin' in validation).toBe(false);
  });

  it('normalizes and validates Indian mobile numbers', () => {
    expect(validation.normalizePhone('+91 98765-43210')).toBe('919876543210');
    expect(validation.isValidIndianPhone('9876543210')).toBe(true);
    expect(validation.isValidIndianPhone('+91 9876543210')).toBe(true);
    expect(validation.isValidIndianPhone('1234567890')).toBe(false);
  });

  it('validates http/https URLs and allows empty strings', () => {
    expect(validation.isValidHttpUrl('')).toBe(true);
    expect(validation.isValidHttpUrl('https://factoryledger.local/logo.png')).toBe(true);
    expect(validation.isValidHttpUrl('ftp://bad.local/logo.png')).toBe(false);
    expect(validation.isValidHttpUrl('javascript:alert(1)')).toBe(false);
  });

  it('validates money precision and positive/non-negative checks', () => {
    expect(validation.isPositiveMoney('10.50')).toBe(true);
    expect(validation.isPositiveMoney('0')).toBe(false);
    expect(validation.isPositiveMoney('10.123')).toBe(false);
    expect(validation.isNonNegativeMoney('0')).toBe(true);
    expect(validation.isNonNegativeMoney('-5')).toBe(false);
  });

  it('validates date ranges up to 366 days', () => {
    expect(validation.isValidDateRange('2026-01-01', '2026-01-31')).toBe(true);
    expect(validation.isValidDateRange('2026-02-01', '2026-01-01')).toBe(false);
    expect(validation.isValidDateRange('2025-01-01', '2026-06-01')).toBe(false);
    expect(validation.isValidDateRange('invalid', '2026-01-01')).toBe(false);
  });

  it('validates paper cup and plastics product forms with optional size for plastics', () => {
    expect(productCategoryOptions).toContain('plastics');
    expect(emptyProductForm.name).toBe(DEFAULT_PAPER_CUP_NAME);
    expect(emptyProductForm.rateMode).toBe('piece');

    const switchedToPlastics = nextProductFormForCategory(emptyProductForm, 'plastics');
    expect(switchedToPlastics.name).toBe('');

    const switchedBackToSpectra = nextProductFormForCategory(
      { ...switchedToPlastics, name: 'Flora' },
      'spectra'
    );
    expect(switchedBackToSpectra.name).toBe('Paper Cup');

    const missingCupSize = validateProductFields({
      name: 'Paper Tea Cup',
      category: 'spectra',
      variety: '',
      rate: '1.25',
      currentStock: '0',
      lowStockThreshold: '0',
      notes: '',
    });
    expect(missingCupSize.variety).toBe('Cup size ml is required');

    const floraErrors = validateProductFields({
      name: 'Flora',
      category: 'plastics',
      variety: '',
      rate: '2.5',
      currentStock: '0',
      lowStockThreshold: '0',
      notes: '',
    });
    expect(floraErrors).toEqual({});

    const duplicatePlastic = validateProductFields(
      {
        name: 'flora',
        category: 'plastics',
        variety: '',
        rate: '2.5',
        currentStock: '0',
        lowStockThreshold: '0',
        notes: '',
      },
      [{ id: 'p1', name: 'Flora', category: 'plastics', variety: '' }]
    );
    expect(duplicatePlastic.productIdentity).toBeTruthy();

    expect(formatProductDisplayName({ name: 'Flora', category: 'plastics', variety: '' })).toBe('Flora (Plastics)');
    expect(formatProductDisplayName({ name: 'Plastic Glass', category: 'plastics', variety: '250ml' })).toBe(
      'Plastic Glass (Plastics / 250ml)'
    );
    expect(formatProductDisplayName({ name: 'Paper Tea Cup', category: 'spectra', variety: '55' })).toBe(
      'Paper Tea Cup (Spectra / 55ml)'
    );
  });
});
