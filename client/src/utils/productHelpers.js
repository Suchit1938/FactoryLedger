import { isPositiveMoney } from './validation.js';

export const productCategoryOptions = ['non-spectra', 'spectra', 'plastics'];
export const DEFAULT_PAPER_CUP_NAME = 'Paper Cup';

export const emptyProductForm = {
  name: DEFAULT_PAPER_CUP_NAME,
  category: 'non-spectra',
  variety: '',
  unitLabel: 'pack',
  rateMode: 'piece',
  rate: '',
  currentStock: '0',
  lowStockThreshold: '0',
  notes: '',
};

export function nextProductFormForCategory(currentForm, nextCategory) {
  const normalizedNext = normalizeProductPart(nextCategory);
  const currentName = normalizeProductPart(currentForm.name);

  if (normalizedNext === 'plastics') {
    const shouldClearPaperName = currentName === 'paper cup' || currentName === 'paper tea cup';
    return {
      ...currentForm,
      category: nextCategory,
      name: shouldClearPaperName ? '' : currentForm.name,
    };
  }

  return {
    ...currentForm,
    category: nextCategory,
    name: DEFAULT_PAPER_CUP_NAME,
  };
}

export function toTitleCase(value) {
  return String(value || '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function formatVarietyLabel(variety) {
  const clean = String(variety || '').trim();
  if (!clean) {
    return '';
  }

  return /^\d+$/.test(clean) ? `${clean}ml` : clean;
}

export function formatProductDisplayName(product) {
  if (!product) {
    return '';
  }

  const categoryLabel = toTitleCase(product.category);
  const sizeLabel = formatVarietyLabel(product.variety);
  const meta = [categoryLabel, sizeLabel].filter(Boolean).join(' / ');
  return meta ? `${product.name} (${meta})` : product.name;
}

export function normalizeProductPart(value) {
  return String(value || '').trim().toLowerCase();
}

export function productIdentityKey(product) {
  return [
    normalizeProductPart(product.name),
    normalizeProductPart(product.category),
    normalizeProductPart(product.variety),
  ].join('|');
}

export function validateProductFields(form, existingProducts = [], editingProductId) {
  const errors = {};
  const isPlastics = normalizeProductPart(form.category) === 'plastics';
  const trimmedVariety = String(form.variety || '').trim();

  if (!String(form.name || '').trim()) {
    errors.name = 'Product name is required';
  } else if (String(form.name || '').length > 80) {
    errors.name = 'Product name must be 80 characters or less';
  }

  if (!String(form.category || '').trim()) {
    errors.category = 'Category is required';
  }

  if (!isPlastics) {
    if (!trimmedVariety) {
      errors.variety = 'Cup size ml is required';
    } else if (!/^\d{1,4}$/.test(trimmedVariety)) {
      errors.variety = 'Cup size ml must be a whole number';
    }
  } else if (trimmedVariety.length > 30) {
    errors.variety = 'Size must be 30 characters or less';
  }

  if (!isPositiveMoney(form.rate, 4)) {
    errors.rate = 'Base rate (per piece) must be greater than zero and use at most 4 decimal places';
  }

  if (!Number.isFinite(Number(form.currentStock)) || Number(form.currentStock) < 0) {
    errors.currentStock = 'Opening stock cannot be negative';
  }

  if (!Number.isFinite(Number(form.lowStockThreshold)) || Number(form.lowStockThreshold) < 0) {
    errors.lowStockThreshold = 'Low-stock threshold cannot be negative';
  }

  if (String(form.notes || '').length > 500) {
    errors.notes = 'Notes must be 500 characters or less';
  }

  const duplicate = existingProducts.find((item) => (
    item.id !== editingProductId && productIdentityKey(item) === productIdentityKey(form)
  ));

  if (duplicate) {
    errors.productIdentity = 'This product is already added with the same name, category, and size';
  }

  return errors;
}
