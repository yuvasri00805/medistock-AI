export type MedicineSourceType =
  | 'manual'
  | 'ai_packaging'
  | 'barcode'
  | 'invoice_direct'
  | 'invoice_barcode_verified';

export type StockStatusLevel = 'sufficient' | 'low_stock' | 'expiring_soon' | 'expired';

export type OrderStatus = 'pending_approval' | 'ordered' | 'delivered' | 'rejected';

export type MovementType = 'intake' | 'sale' | 'restock' | 'adjustment';

export interface PharmacyOwner {
  uid: string;
  pharmacyName: string;
  ownerName: string;
  email: string;
  phone?: string;
  licenseNumber?: string;
  defaultSupplierName?: string;
  defaultSupplierContact?: string;
  expiryAlertDays: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Medicine {
  id: string;
  ownerId: string;
  name: string;
  activeIngredient?: string;
  category: string;
  barcode: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  quantity: number;
  minStockLevel: number;
  unitPrice: number;
  supplierName: string;
  supplierContact: string;
  sourceType: MedicineSourceType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MedicineInput {
  name: string;
  activeIngredient?: string;
  category: string;
  barcode: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  quantity: number;
  minStockLevel: number;
  unitPrice: number;
  supplierName: string;
  supplierContact: string;
  sourceType: MedicineSourceType;
}

export interface SaleRecord {
  id: string;
  ownerId: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  barcode: string;
  quantitySold: number;
  unitPrice: number;
  totalAmount: number;
  customerNote?: string;
  soldAt?: unknown;
}

export interface ReorderRequest {
  id: string;
  ownerId: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  currentStock: number;
  minStockLevel: number;
  suggestedQuantity: number;
  orderedQuantity: number;
  unitPrice: number;
  estimatedCost: number;
  supplierName: string;
  supplierContact: string;
  status: OrderStatus;
  aiReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  approvedAt?: unknown;
  deliveredAt?: unknown;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  type: MovementType;
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  note?: string;
  createdAt?: unknown;
}

export interface ScannedDocumentItem {
  name: string;
  activeIngredient: string | null;
  category: string | null;
  batchNumber: string | null;
  mfgDate: string | null;
  expiryDate: string | null;
  hasExpiryDate: boolean;
  barcode: string | null;
  quantity: number | null;
  unitPrice: number | null;
  uncertainFields: string[];
}

export interface ScannedDocumentResult {
  documentType: 'invoice' | 'packaging';
  supplierName: string | null;
  supplierContact: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  items: ScannedDocumentItem[];
}

export interface StockoutForecast {
  medicineId: string;
  medicineName: string;
  daysUntilStockout: number;
  riskLevel: 'critical' | 'warning' | 'moderate' | string;
  suggestedReorderQty: number;
  seasonalTrendNote: string;
  rationale: string;
}

export interface ExpiryRecommendation {
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  daysToExpiry: number;
  actionRecommendation: string;
}

export interface AIInventoryInsights {
  summary: string;
  stockoutForecasts: StockoutForecast[];
  expiryRecommendations: ExpiryRecommendation[];
}
