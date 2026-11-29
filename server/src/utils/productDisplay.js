function toTitleCase(value) {
  return String(value || '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function formatVarietyLabel(variety) {
  const clean = String(variety || '').trim();
  if (!clean) {
    return '';
  }

  return /^\d+$/.test(clean) ? `${clean}ml` : clean;
}

function formatProductDisplayName(product) {
  if (!product) {
    return '';
  }

  const categoryLabel = toTitleCase(product.category);
  const sizeLabel = formatVarietyLabel(product.variety);
  const meta = [categoryLabel, sizeLabel].filter(Boolean).join(' / ');
  return meta ? `${product.name} (${meta})` : product.name;
}

module.exports = {
  formatProductDisplayName,
  formatVarietyLabel,
  toTitleCase,
};
