import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { buildCustomerBillText } from './billHelpers.js';
import { normalizePhone } from './validation.js';

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to render bill image'));
    image.src = dataUrl;
  });
}

function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+)/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}

export function formatWhatsAppPhone(phone) {
  const digits = normalizePhone(phone);

  if (/^[6-9]\d{9}$/.test(digits)) {
    return `91${digits}`;
  }

  if (/^91[6-9]\d{9}$/.test(digits)) {
    return digits;
  }

  return digits;
}

export function buildWhatsAppShareUrl(bill) {
  const phone = formatWhatsAppPhone(bill?.customerPhoneSnapshot);
  const text = encodeURIComponent(buildCustomerBillText(bill));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function billFileBaseName(bill) {
  const rawNumber = String(bill?.billNumber || 'bill').trim();
  const safeNumber = rawNumber.replace(/[^a-zA-Z0-9_-]+/g, '-');
  return safeNumber || 'bill';
}

export async function exportElementToPngDataUrl(element) {
  if (!element) {
    throw new Error('Bill preview is not ready yet');
  }

  return toPng(element, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
  });
}

export async function downloadBillPng(element, bill) {
  const dataUrl = await exportElementToPngDataUrl(element);
  const link = document.createElement('a');
  link.download = `${billFileBaseName(bill)}.png`;
  link.href = dataUrl;
  link.click();
}

export async function copyBillImageToClipboard(element) {
  if (!navigator.clipboard?.write || typeof window.ClipboardItem === 'undefined') {
    throw new Error('Clipboard image copy is not supported in this browser. Use Download Image instead.');
  }

  const dataUrl = await exportElementToPngDataUrl(element);
  const blob = dataUrlToBlob(dataUrl);
  await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
}

export async function downloadBillPdf(element, bill) {
  const dataUrl = await exportElementToPngDataUrl(element);
  const image = await loadImage(dataUrl);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 12;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;

  const targetWidth = Math.min(maxWidth, 148);
  const targetHeight = (image.height * targetWidth) / image.width;
  const xOffset = (pageWidth - targetWidth) / 2;

  if (targetHeight <= maxHeight) {
    pdf.addImage(dataUrl, 'PNG', xOffset, margin, targetWidth, targetHeight, undefined, 'FAST');
  } else {
    let remainingHeight = targetHeight;
    let positionY = margin;

    pdf.addImage(dataUrl, 'PNG', xOffset, positionY, targetWidth, targetHeight, undefined, 'FAST');
    remainingHeight -= maxHeight;

    while (remainingHeight > 0) {
      positionY -= maxHeight;
      pdf.addPage();
      pdf.addImage(dataUrl, 'PNG', xOffset, positionY, targetWidth, targetHeight, undefined, 'FAST');
      remainingHeight -= maxHeight;
    }
  }

  pdf.save(`${billFileBaseName(bill)}.pdf`);
}
