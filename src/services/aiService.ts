import { auth } from '../firebase';
import type {
  AIInventoryInsights,
  Medicine,
  SaleRecord,
  ScannedDocumentResult,
} from '../types/pharmacy';
import { timestampToMillis } from '../utils/inventoryLogic';

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to run AI analysis.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function scanDocumentOrPackaging(
  imageBase64: string,
  mimeType: string,
  mode: 'auto' | 'invoice' | 'packaging' = 'auto'
): Promise<ScannedDocumentResult> {
  const headers = await getAuthHeaders();
  const response = await fetch('/api/ai/scan-document', {
    method: 'POST',
    headers,
    body: JSON.stringify({ imageBase64, mimeType, mode }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Failed to scan document or medicine packaging.');
  }
  return data as ScannedDocumentResult;
}

export async function fetchInventoryInsights(
  medicines: Medicine[],
  sales: SaleRecord[],
  expiryAlertDays: number
): Promise<AIInventoryInsights> {
  const headers = await getAuthHeaders();
  const compactMedicines = medicines.slice(0, 120).map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    batchNumber: m.batchNumber,
    expiryDate: m.expiryDate,
    quantity: m.quantity,
    minStockLevel: m.minStockLevel,
    unitPrice: m.unitPrice,
  }));

  const compactSales = sales.slice(0, 250).map((s) => ({
    medicineId: s.medicineId,
    medicineName: s.medicineName,
    quantitySold: s.quantitySold,
    soldAtIso: new Date(timestampToMillis(s.soldAt) || Date.now()).toISOString(),
  }));

  const response = await fetch('/api/ai/inventory-insights', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      medicines: compactMedicines,
      sales: compactSales,
      expiryAlertDays,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Failed to compute AI inventory insights.');
  }
  return data as AIInventoryInsights;
}
