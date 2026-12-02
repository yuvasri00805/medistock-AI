import type { Medicine, MedicineInput, SaleRecord, StockStatusLevel } from '../types/pharmacy';

export const BARCODE_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const BATCH_REGEX = /^[a-zA-Z0-9_\-./]+$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeBarcode(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function sanitizeBatch(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_\-./]/g, '');
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysUntilExpiry(expiryDate: string, referenceDate?: Date): number {
  if (!DATE_REGEX.test(expiryDate)) return 9999;
  const [y, m, d] = expiryDate.split('-').map(Number);
  const exp = new Date(y, m - 1, d);
  const ref = referenceDate
    ? new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
    : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const diffMs = exp.getTime() - ref.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function isExpiredMedicine(medicine: Pick<Medicine, 'expiryDate'>): boolean {
  return getDaysUntilExpiry(medicine.expiryDate) <= 0;
}

export function isExpiringSoon(
  medicine: Pick<Medicine, 'expiryDate'>,
  alertDays = 30
): boolean {
  const days = getDaysUntilExpiry(medicine.expiryDate);
  return days > 0 && days <= alertDays;
}

export function isLowStock(medicine: Pick<Medicine, 'quantity' | 'minStockLevel'>): boolean {
  return medicine.quantity <= medicine.minStockLevel;
}

export function getMedicinePrimaryStatus(
  medicine: Pick<Medicine, 'expiryDate' | 'quantity' | 'minStockLevel'>,
  alertDays = 30
): StockStatusLevel {
  if (isExpiredMedicine(medicine)) return 'expired';
  if (isExpiringSoon(medicine, alertDays)) return 'expiring_soon';
  if (isLowStock(medicine)) return 'low_stock';
  return 'sufficient';
}

export function findDuplicateBatch(
  medicines: Medicine[],
  barcode: string,
  batchNumber: string,
  excludeId?: string
): Medicine | undefined {
  const normBarcode = sanitizeBarcode(barcode).toLowerCase();
  const normBatch = sanitizeBatch(batchNumber).toLowerCase();
  return medicines.find(
    (m) =>
      m.id !== excludeId &&
      m.barcode.toLowerCase() === normBarcode &&
      m.batchNumber.toLowerCase() === normBatch
  );
}

export function validateMedicineInput(
  input: MedicineInput,
  existingMedicines: Medicine[],
  excludeId?: string
): string | null {
  const name = input.name.trim();
  if (!name || name.length > 140) return 'Medicine name must be between 1 and 140 characters.';

  const category = input.category.trim();
  if (!category || category.length > 80) return 'Category is required (max 80 characters).';

  const barcode = sanitizeBarcode(input.barcode);
  if (!barcode || barcode.length > 64 || !BARCODE_REGEX.test(barcode)) {
    return 'Barcode must contain 1-64 alphanumeric characters, hyphens, or underscores.';
  }

  const batch = sanitizeBatch(input.batchNumber);
  if (!batch || batch.length > 64 || !BATCH_REGEX.test(batch)) {
    return 'Batch number must contain 1-64 valid characters.';
  }

  if (!DATE_REGEX.test(input.mfgDate)) {
    return 'Manufacturing date must use YYYY-MM-DD format.';
  }

  if (!DATE_REGEX.test(input.expiryDate)) {
    return 'Expiry date must use YYYY-MM-DD format.';
  }

  if (input.expiryDate <= input.mfgDate) {
    return 'Expiry date must be after the manufacturing date.';
  }

  if (!Number.isInteger(input.quantity) || input.quantity < 0 || input.quantity > 1_000_000) {
    return 'Quantity must be a whole number between 0 and 1,000,000.';
  }

  if (!Number.isInteger(input.minStockLevel) || input.minStockLevel < 0 || input.minStockLevel > 100_000) {
    return 'Minimum stock level must be a whole number between 0 and 100,000.';
  }

  if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0 || input.unitPrice > 1_000_000) {
    return 'Unit price must be a non-negative number.';
  }

  if (!input.supplierName.trim() || input.supplierName.trim().length > 120) {
    return 'Supplier name is required (max 120 characters).';
  }

  if (!input.supplierContact.trim() || input.supplierContact.trim().length > 160) {
    return 'Supplier contact is required (max 160 characters).';
  }

  const dup = findDuplicateBatch(existingMedicines, barcode, batch, excludeId);
  if (dup) {
    return `Duplicate entry blocked: "${dup.name}" already exists with barcode ${dup.barcode} and batch ${dup.batchNumber}.`;
  }

  return null;
}

export function calculateSuggestedReorderQty(
  medicine: Pick<Medicine, 'id' | 'quantity' | 'minStockLevel'>,
  sales: SaleRecord[]
): number {
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentUnits = sales
    .filter((s) => s.medicineId === medicine.id && timestampToMillis(s.soldAt) >= thirtyDaysAgo)
    .reduce((acc, s) => acc + s.quantitySold, 0);

  const targetBuffer = Math.max(medicine.minStockLevel * 3, recentUnits, 20);
  const deficit = targetBuffer - medicine.quantity;
  return Math.max(deficit, medicine.minStockLevel * 2, 10);
}

export function timestampToMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function formatTimestamp(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
