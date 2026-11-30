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
import {
  formatCustomerSlipLineSpec,
  formatCustomerSlipProductHeading,
  groupBillItemsForCustomerSlip,
  resolveAutomatedCustomerPricing,
  validateBillLine,
  validateBillSummary,
} from '../utils/billHelpers.js';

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

  it('allows multiple lines of the same product with combined stock check and formats customer slip headings/specs', () => {
    const product = { id: 'p1', displayName: 'Paper Cup (Non Spectra / 55ml)', rate: 0.19, rateMode: 'piece', currentStock: 8 };
    const existingItems = [
      { product: 'p1', quantity: '5', packagingSize: '280', packetCountPerCarton: '30', rate: '0.19', rateMode: 'piece' },
    ];

    const belowBaseRate = validateBillLine(
      { product: 'p1', quantity: '2', packagingSize: '280', packetCountPerCarton: '30', rate: '0.15', rateMode: 'piece' },
      product,
      { isDraft: true, items: [] }
    );
    expect(belowBaseRate.rate).toMatch(/base rate \(0\.19\)/i);

    const customer = {
      id: 'c1',
      rateOverrides: [{ product: 'p1', rate: 0.21, rateMode: 'piece' }],
    };
    expect(
      resolveAutomatedCustomerPricing(product, customer, { p1: { rate: 0.23, rateMode: 'piece', billNumber: 'FL-00010' } })
    ).toMatchObject({ rate: 0.23, source: 'last-bill' });
    expect(resolveAutomatedCustomerPricing(product, customer, {})).toMatchObject({
      rate: 0.21,
      source: 'decided',
    });
    expect(resolveAutomatedCustomerPricing(product, { id: 'c2', rateOverrides: [] }, {})).toMatchObject({
      rate: 0.19,
      source: 'base',
    });

    const validSecondLine = validateBillLine(
      { product: 'p1', quantity: '3', packagingSize: '250', packetCountPerCarton: '25', rate: '0.2', rateMode: 'piece' },
      product,
      { isDraft: true, items: existingItems }
    );
    expect(validSecondLine).toEqual({});

    const overStockSecondLine = validateBillLine(
      { product: 'p1', quantity: '4', packagingSize: '250', packetCountPerCarton: '25', rate: '0.2', rateMode: 'piece' },
      product,
      { isDraft: true, items: existingItems }
    );
    expect(overStockSecondLine.quantity).toMatch(/3 cartons left/i);

    const summaryErrors = validateBillSummary({
      customerId: 'c1',
      items: [
        ...existingItems,
        { product: 'p1', quantity: '3', packagingSize: '250', packetCountPerCarton: '25', rate: '0.2', rateMode: 'piece' },
      ],
      paidAmount: '0',
      total: 1000,
      note: '',
    });
    expect(summaryErrors).toEqual({});

    expect(
      formatCustomerSlipProductHeading({
        productNameSnapshot: 'Paper Cup (Non Spectra / 55ml)',
        categorySnapshot: 'non-spectra',
        varietySnapshot: '55',
      })
    ).toBe('55ml');

    expect(
      formatCustomerSlipProductHeading({
        productNameSnapshot: 'Paper Cup (Spectra / 55ml)',
        categorySnapshot: 'spectra',
        varietySnapshot: '55',
      })
    ).toBe('55ml Spectra');

    expect(
      formatCustomerSlipProductHeading({
        productNameSnapshot: 'Flora (Plastics)',
        categorySnapshot: 'plastics',
        varietySnapshot: '',
      })
    ).toBe('Flora');

    expect(
      formatCustomerSlipLineSpec({
        quantity: 5,
        packetCountPerCartonSnapshot: 30,
        unitSnapshot: '280 pcs',
        rateSnapshot: 0.19,
        rateModeSnapshot: 'piece',
      })
    ).toBe('5 X 30 X 280 X 0.19');

    const grouped = groupBillItemsForCustomerSlip([
      {
        product: 'p1',
        productNameSnapshot: 'Paper Cup (Non Spectra / 55ml)',
        categorySnapshot: 'non-spectra',
        varietySnapshot: '55',
        quantity: 5,
        packetCountPerCartonSnapshot: 30,
        unitSnapshot: '280 pcs',
        rateSnapshot: 0.19,
        rateModeSnapshot: 'piece',
        lineTotal: 7980,
      },
      {
        product: 'p1',
        productNameSnapshot: 'Paper Cup (Non Spectra / 55ml)',
        categorySnapshot: 'non-spectra',
        varietySnapshot: '55',
        quantity: 2,
        packetCountPerCartonSnapshot: 25,
        unitSnapshot: '250 pcs',
        rateSnapshot: 0.2,
        rateModeSnapshot: 'piece',
        lineTotal: 2500,
      },
      {
        product: 'p2',
        productNameSnapshot: 'Paper Cup (Spectra / 55ml)',
        categorySnapshot: 'spectra',
        varietySnapshot: '55',
        quantity: 1,
        packetCountPerCartonSnapshot: 20,
        unitSnapshot: '200 pcs',
        rateSnapshot: 0.25,
        rateModeSnapshot: 'piece',
        lineTotal: 1000,
      },
    ]);

    expect(grouped).toHaveLength(2);
    expect(grouped[0].heading).toBe('55ml');
    expect(grouped[0].items).toHaveLength(2);
    expect(grouped[1].heading).toBe('55ml Spectra');
    expect(grouped[1].items).toHaveLength(1);
  });
});
