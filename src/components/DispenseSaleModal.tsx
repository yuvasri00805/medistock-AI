import React, { useEffect, useState } from 'react';
import { AlertCircle, Barcode, ShoppingBag, X } from 'lucide-react';
import { dispenseMedicineSale } from '../services/pharmacyService';
import type { Medicine, ReorderRequest, SaleRecord } from '../types/pharmacy';
import {
  formatCurrency,
  getDaysUntilExpiry,
  isExpiredMedicine,
} from '../utils/inventoryLogic';

interface DispenseSaleModalProps {
  isOpen: boolean;
  ownerId: string;
  initialMedicine: Medicine | null;
  medicines: Medicine[];
  orders: ReorderRequest[];
  sales: SaleRecord[];
  onClose: () => void;
  onRequestBarcodeLookup: (onFound: (barcode: string, matched?: Medicine) => void) => void;
}

export function DispenseSaleModal({
  isOpen,
  ownerId,
  initialMedicine,
  medicines,
  orders,
  sales,
  onClose,
  onRequestBarcodeLookup,
}: DispenseSaleModalProps) {
  const [selectedId, setSelectedId] = useState('');
  const [quantitySold, setQuantitySold] = useState(1);
  const [customerNote, setCustomerNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const sellableMedicines = medicines.filter((m) => !isExpiredMedicine(m) && m.quantity > 0);
  const expiredMatches = medicines.filter((m) => isExpiredMedicine(m));

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccessMsg(null);
    setQuantitySold(1);
    setCustomerNote('');
    if (initialMedicine) {
      setSelectedId(initialMedicine.id);
    } else if (sellableMedicines.length > 0) {
      setSelectedId(sellableMedicines[0].id);
    } else {
      setSelectedId('');
    }
  }, [isOpen, initialMedicine]);

  const selectedMedicine = medicines.find((m) => m.id === selectedId) ?? null;
  const selectedIsExpired = selectedMedicine ? isExpiredMedicine(selectedMedicine) : false;

  const handleDispense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!selectedMedicine) {
      setError('Select an available medicine batch first.');
      return;
    }
    if (selectedIsExpired) {
      setError(
        `Sale blocked: ${selectedMedicine.name} (Batch ${selectedMedicine.batchNumber}) expired on ${selectedMedicine.expiryDate}. Expired medicines cannot be sold.`
      );
      return;
    }
    if (quantitySold < 1 || quantitySold > selectedMedicine.quantity) {
      setError(`Enter a quantity between 1 and ${selectedMedicine.quantity}.`);
      return;
    }

    setSubmitting(true);
    try {
      const result = await dispenseMedicineSale(
        ownerId,
        selectedMedicine,
        Math.round(quantitySold),
        customerNote,
        orders,
        sales
      );
      setSuccessMsg(
        `Dispensed ${quantitySold} unit(s) of ${selectedMedicine.name}. Remaining stock: ${result.newQuantity}.${
          result.reorderCreated
            ? ' Low-stock threshold reached — a reorder approval alert has been queued.'
            : ''
        }`
      );
      setQuantitySold(1);
      setCustomerNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispense medicine.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Dispense / Record Sale</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Stock updates automatically. Expired batches are strictly blocked from sale.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dispense modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleDispense} className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">Medicine Selection</span>
            <button
              type="button"
              onClick={() =>
                onRequestBarcodeLookup((code) => {
                  const sellableMatch = sellableMedicines.find(
                    (m) => m.barcode.toLowerCase() === code.toLowerCase()
                  );
                  if (sellableMatch) {
                    setSelectedId(sellableMatch.id);
                    setError(null);
                    return;
                  }
                  const expiredMatch = expiredMatches.find(
                    (m) => m.barcode.toLowerCase() === code.toLowerCase()
                  );
                  if (expiredMatch) {
                    setSelectedId(expiredMatch.id);
                    setError(
                      `Scanned medicine "${expiredMatch.name}" (Batch ${expiredMatch.batchNumber}) expired on ${expiredMatch.expiryDate} and cannot be sold.`
                    );
                  } else {
                    setError(`No available stock found for barcode ${code}.`);
                  }
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Barcode className="w-3.5 h-3.5" />
              Scan Barcode
            </button>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {successMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Available Medicine Batch *
            </label>
            <select
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setError(null);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {sellableMedicines.length === 0 && (
                <option value="">No non-expired stock available</option>
              )}
              {sellableMedicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · Batch {m.batchNumber} · {m.quantity} left · Exp {m.expiryDate}
                </option>
              ))}
            </select>
          </div>

          {selectedMedicine && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-slate-500">Available</p>
                <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  {selectedMedicine.quantity} units
                </p>
              </div>
              <div>
                <p className="text-slate-500">Unit Price</p>
                <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  {formatCurrency(selectedMedicine.unitPrice)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Days to Expiry</p>
                <p
                  className={`font-mono font-semibold tabular-nums mt-0.5 ${
                    selectedIsExpired ? 'text-red-700' : 'text-slate-900'
                  }`}
                >
                  {selectedIsExpired
                    ? 'Expired'
                    : `${getDaysUntilExpiry(selectedMedicine.expiryDate)} days`}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantity to Dispense *
              </label>
              <input
                type="number"
                required
                min={1}
                max={selectedMedicine?.quantity || 1}
                value={quantitySold}
                onChange={(e) => setQuantitySold(Math.max(1, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Total Sale</label>
              <div className="px-3 py-2 text-sm font-mono font-semibold tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900">
                {selectedMedicine
                  ? formatCurrency(selectedMedicine.unitPrice * quantitySold)
                  : '$0.00'}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Prescription / Customer Reference (Optional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={customerNote}
              onChange={(e) => setCustomerNote(e.target.value)}
              placeholder="Rx #4021 or walk-in counter"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedMedicine || selectedIsExpired}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40"
            >
              <ShoppingBag className="w-4 h-4" />
              {submitting ? 'Dispensing...' : 'Confirm Sale'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
