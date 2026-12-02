import React, { useEffect, useState } from 'react';
import { Barcode, Sparkles, X } from 'lucide-react';
import { addMedicineBatch, updateMedicineBatch } from '../services/pharmacyService';
import type {
  Medicine,
  MedicineInput,
  MedicineSourceType,
  PharmacyOwner,
  ReorderRequest,
  SaleRecord,
} from '../types/pharmacy';
import {
  getTodayIso,
  sanitizeBarcode,
  sanitizeBatch,
  validateMedicineInput,
} from '../utils/inventoryLogic';

interface AddEditMedicineModalProps {
  isOpen: boolean;
  ownerId: string;
  profile: PharmacyOwner | null;
  editingMedicine: Medicine | null;
  prefill?: Partial<MedicineInput> | null;
  medicines: Medicine[];
  orders: ReorderRequest[];
  sales: SaleRecord[];
  onClose: () => void;
  onRequestBarcodeScan: (onScanned: (barcode: string, matched?: Medicine) => void) => void;
  onRequestAiScan: () => void;
}

const CATEGORIES = [
  'Analgesic',
  'Antibiotic',
  'Antihistamine',
  'Cardiovascular',
  'Antidiabetic',
  'Gastrointestinal',
  'Respiratory',
  'Vitamin/Supplement',
  'Dermatology',
  'Other',
];

export function AddEditMedicineModal({
  isOpen,
  ownerId,
  profile,
  editingMedicine,
  prefill,
  medicines,
  orders,
  sales,
  onClose,
  onRequestBarcodeScan,
  onRequestAiScan,
}: AddEditMedicineModalProps) {
  const [name, setName] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [category, setCategory] = useState('Analgesic');
  const [barcode, setBarcode] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [mfgDate, setMfgDate] = useState(getTodayIso());
  const [expiryDate, setExpiryDate] = useState('');
  const [quantity, setQuantity] = useState(20);
  const [minStockLevel, setMinStockLevel] = useState(10);
  const [unitPrice, setUnitPrice] = useState(5.0);
  const [supplierName, setSupplierName] = useState('');
  const [supplierContact, setSupplierContact] = useState('');
  const [sourceType, setSourceType] = useState<MedicineSourceType>('manual');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingMedicine) {
      setName(editingMedicine.name);
      setActiveIngredient(editingMedicine.activeIngredient ?? '');
      setCategory(editingMedicine.category);
      setBarcode(editingMedicine.barcode);
      setBatchNumber(editingMedicine.batchNumber);
      setMfgDate(editingMedicine.mfgDate);
      setExpiryDate(editingMedicine.expiryDate);
      setQuantity(editingMedicine.quantity);
      setMinStockLevel(editingMedicine.minStockLevel);
      setUnitPrice(editingMedicine.unitPrice);
      setSupplierName(editingMedicine.supplierName);
      setSupplierContact(editingMedicine.supplierContact);
      setSourceType(editingMedicine.sourceType);
    } else {
      setName(prefill?.name ?? '');
      setActiveIngredient(prefill?.activeIngredient ?? '');
      setCategory(prefill?.category && CATEGORIES.includes(prefill.category) ? prefill.category : 'Analgesic');
      setBarcode(prefill?.barcode ?? '');
      setBatchNumber(prefill?.batchNumber ?? '');
      setMfgDate(prefill?.mfgDate ?? getTodayIso());
      setExpiryDate(prefill?.expiryDate ?? '');
      setQuantity(prefill?.quantity ?? 20);
      setMinStockLevel(prefill?.minStockLevel ?? 10);
      setUnitPrice(prefill?.unitPrice ?? 5.0);
      setSupplierName(prefill?.supplierName ?? profile?.defaultSupplierName ?? '');
      setSupplierContact(prefill?.supplierContact ?? profile?.defaultSupplierContact ?? '');
      setSourceType(prefill?.sourceType ?? 'manual');
    }
  }, [isOpen, editingMedicine, prefill, profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payload: MedicineInput = {
      name: name.trim(),
      activeIngredient: activeIngredient.trim(),
      category: category.trim(),
      barcode: sanitizeBarcode(barcode),
      batchNumber: sanitizeBatch(batchNumber),
      mfgDate,
      expiryDate,
      quantity: Math.round(Number(quantity)),
      minStockLevel: Math.round(Number(minStockLevel)),
      unitPrice: Number(unitPrice),
      supplierName: supplierName.trim(),
      supplierContact: supplierContact.trim(),
      sourceType,
    };

    const validationError = validateMedicineInput(payload, medicines, editingMedicine?.id);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      if (editingMedicine) {
        await updateMedicineBatch(ownerId, editingMedicine, payload, orders, sales);
      } else {
        await addMedicineBatch(ownerId, payload, sales);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save medicine batch.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {editingMedicine ? 'Edit Medicine Batch' : 'Add Medicine Batch'}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Enter batch details manually, scan a barcode, or extract from packaging/invoice via AI.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {!editingMedicine && (
            <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-200">
              <button
                type="button"
                onClick={() =>
                  onRequestBarcodeScan((code, matched) => {
                    setBarcode(code);
                    setSourceType('barcode');
                    if (matched) {
                      if (!name) setName(matched.name);
                      if (!activeIngredient) setActiveIngredient(matched.activeIngredient ?? '');
                      if (!supplierName) setSupplierName(matched.supplierName);
                      if (!supplierContact) setSupplierContact(matched.supplierContact);
                      setUnitPrice(matched.unitPrice);
                      setMinStockLevel(matched.minStockLevel);
                    }
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Barcode className="w-3.5 h-3.5" />
                Scan Barcode
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestAiScan();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Pack / Invoice Scan
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Medicine Name *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Paracetamol 500mg Tablets"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Active Ingredient</label>
              <input
                type="text"
                maxLength={140}
                value={activeIngredient}
                onChange={(e) => setActiveIngredient(e.target.value)}
                placeholder="Acetaminophen"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Barcode Number *</label>
              <input
                type="text"
                required
                maxLength={64}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="8901234567890"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch Number *</label>
              <input
                type="text"
                required
                maxLength={64}
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="PCM-2026-04A"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Price ($) *</label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Manufacturing Date *</label>
              <input
                type="date"
                required
                value={mfgDate}
                onChange={(e) => setMfgDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date *</label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stock Quantity *</label>
              <input
                type="number"
                required
                min={0}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Minimum Stock Threshold *
              </label>
              <input
                type="number"
                required
                min={0}
                value={minStockLevel}
                onChange={(e) => setMinStockLevel(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="MedLine Wholesale Pharma"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Contact *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={supplierContact}
                onChange={(e) => setSupplierContact(e.target.value)}
                placeholder="orders@medlinepharma.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingMedicine ? 'Update Batch' : 'Add to Inventory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
