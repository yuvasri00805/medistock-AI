import { useState } from 'react';
import {
  Barcode,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { deleteMedicineBatch } from '../services/pharmacyService';
import type { Medicine } from '../types/pharmacy';
import {
  formatCurrency,
  getDaysUntilExpiry,
  getMedicinePrimaryStatus,
  isExpiredMedicine,
  isExpiringSoon,
  isLowStock,
} from '../utils/inventoryLogic';
import { StatusIndicator } from './StatusIndicator';

interface InventoryViewProps {
  medicines: Medicine[];
  expiryAlertDays: number;
  onAddNew: () => void;
  onEdit: (medicine: Medicine) => void;
  onDispense: (medicine: Medicine) => void;
  onOpenAiScanner: () => void;
  onOpenBarcodeScanner: () => void;
}

export function InventoryView({
  medicines,
  expiryAlertDays,
  onAddNew,
  onEdit,
  onDispense,
  onOpenAiScanner,
  onOpenBarcodeScanner,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'available' | 'low_stock' | 'expiring' | 'expired'>('available');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const queryText = search.trim().toLowerCase();

  const filtered = medicines.filter((m) => {
    const matchesSearch =
      !queryText ||
      m.name.toLowerCase().includes(queryText) ||
      (m.activeIngredient ?? '').toLowerCase().includes(queryText) ||
      m.barcode.toLowerCase().includes(queryText) ||
      m.batchNumber.toLowerCase().includes(queryText) ||
      m.supplierName.toLowerCase().includes(queryText);

    if (!matchesSearch) return false;
    if (filter === 'available') return !isExpiredMedicine(m);
    if (filter === 'low_stock') return !isExpiredMedicine(m) && isLowStock(m);
    if (filter === 'expiring') return !isExpiredMedicine(m) && isExpiringSoon(m, expiryAlertDays);
    if (filter === 'expired') return isExpiredMedicine(m);
    return true;
  });

  const handleDelete = async (med: Medicine) => {
    setDeletingId(med.id);
    try {
      await deleteMedicineBatch(med.id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Medicine Inventory</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Active sellable batches are separated from expired stock. Duplicate barcode + batch combinations are blocked automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAiScanner}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Pack / Invoice Scan
          </button>
          <button
            type="button"
            onClick={onOpenBarcodeScanner}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Barcode className="w-3.5 h-3.5" />
            Scan Barcode
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Medicine
          </button>
        </div>
      </div>

      {/* Search & Segmented Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine name, barcode, batch, supplier..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'available', label: 'Available Stock' },
              { id: 'low_stock', label: 'Low Stock' },
              { id: 'expiring', label: 'Nearing Expiry' },
              { id: 'expired', label: 'Expired Quarantine' },
              { id: 'all', label: 'All Batches' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              {medicines.length === 0
                ? 'No medicine batches in inventory yet.'
                : 'No batches match your current filter.'}
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={onOpenAiScanner}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                Scan Invoice or Packaging
              </button>
              <button
                type="button"
                onClick={onAddNew}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Add Manually
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Medicine &amp; Category</th>
                  <th className="py-3 px-3 font-medium">Barcode / Batch</th>
                  <th className="py-3 px-3 font-medium">Mfg / Expiry</th>
                  <th className="py-3 px-3 font-medium text-right">Stock / Min</th>
                  <th className="py-3 px-3 font-medium text-right">Unit Price</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((med) => {
                  const status = getMedicinePrimaryStatus(med, expiryAlertDays);
                  const days = getDaysUntilExpiry(med.expiryDate);
                  const expired = isExpiredMedicine(med);
                  return (
                    <tr
                      key={med.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        expired ? 'bg-red-50/20' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{med.name}</p>
                        <p className="text-slate-500 mt-0.5">
                          {med.category}
                          {med.activeIngredient ? ` · ${med.activeIngredient}` : ''} ·{' '}
                          {med.supplierName}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">
                        <div>{med.barcode}</div>
                        <div className="text-slate-500">Batch {med.batchNumber}</div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                        <div className="text-slate-500">Mfg {med.mfgDate}</div>
                        <div className={expired ? 'text-red-700 font-semibold' : ''}>
                          Exp {med.expiryDate}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <span className="font-semibold text-slate-900">{med.quantity}</span>
                        <span className="text-slate-400"> / {med.minStockLevel}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                        {formatCurrency(med.unitPrice)}
                      </td>
                      <td className="py-3 px-3">
                        <StatusIndicator
                          status={status}
                          detail={
                            status === 'expired'
                              ? 'Blocked'
                              : status === 'expiring_soon'
                                ? `${days}d left`
                                : status === 'low_stock'
                                  ? `${med.quantity} left`
                                  : undefined
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={expired || med.quantity === 0}
                            onClick={() => onDispense(med)}
                            title={expired ? 'Expired batches cannot be sold' : 'Dispense sale'}
                            className="p-1.5 text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 rounded-md disabled:opacity-30"
                          >
                            <ShoppingBag className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(med)}
                            title="Edit batch"
                            className="p-1.5 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === med.id}
                            onClick={() => handleDelete(med)}
                            title="Remove batch"
                            className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md disabled:opacity-40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
