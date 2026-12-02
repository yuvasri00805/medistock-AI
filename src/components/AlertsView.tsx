import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { Medicine, ReorderRequest } from '../types/pharmacy';
import {
  getDaysUntilExpiry,
  isExpiredMedicine,
  isExpiringSoon,
  isLowStock,
} from '../utils/inventoryLogic';

interface AlertsViewProps {
  medicines: Medicine[];
  orders: ReorderRequest[];
  expiryAlertDays: number;
  onGoToOrders: () => void;
  onGoToInventory: () => void;
}

export function AlertsView({
  medicines,
  orders,
  expiryAlertDays,
  onGoToOrders,
  onGoToInventory,
}: AlertsViewProps) {
  const expired = medicines.filter((m) => isExpiredMedicine(m));
  const expiringSoon = medicines.filter((m) => isExpiringSoon(m, expiryAlertDays));
  const lowStock = medicines.filter((m) => !isExpiredMedicine(m) && isLowStock(m));
  const sufficient = medicines.filter(
    (m) => !isExpiredMedicine(m) && !isExpiringSoon(m, expiryAlertDays) && !isLowStock(m)
  );
  const pendingApprovals = orders.filter((o) => o.status === 'pending_approval');

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Stock &amp; Expiry Notifications
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Color-coded alerts: Green (Sufficient stock) · Yellow (Low stock) · Orange (Expiry approaching) · Red (Expired).
        </p>
      </div>

      {/* Color Legend Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700">
            <XCircle className="w-4 h-4" />
            Red · Expired
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {expired.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-700">
            <Clock className="w-4 h-4" />
            Orange · Expiring Soon
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {expiringSoon.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
            <AlertTriangle className="w-4 h-4" />
            Yellow · Low Stock
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {lowStock.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4" />
            Green · Sufficient
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {sufficient.length}
          </p>
        </div>
      </div>

      {/* Expired Alerts (Red) */}
      {expired.length > 0 && (
        <section className="bg-white border border-red-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-red-50 border-b border-red-200 flex items-center justify-between">
            <span className="text-sm font-bold text-red-900">
              Expired Medicines (Blocked from Dispensing)
            </span>
            <button
              type="button"
              onClick={onGoToInventory}
              className="text-xs font-semibold text-red-800 hover:underline"
            >
              Inspect Quarantine
            </button>
          </div>
          <div className="divide-y divide-red-100">
            {expired.map((med) => (
              <div key={med.id} className="p-4 flex items-start gap-3 text-xs">
                <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">
                    {med.name} · Batch <span className="font-mono">{med.batchNumber}</span>
                  </p>
                  <p className="text-red-700 mt-0.5">
                    {med.quantity} units expired on <span className="font-mono">{med.expiryDate}</span>. Separated from available stock.
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Expiry Approaching Alerts (Orange) */}
      {expiringSoon.length > 0 && (
        <section className="bg-white border border-orange-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-orange-50 border-b border-orange-200">
            <span className="text-sm font-bold text-orange-900">
              Expiry Approaching Warnings ({expiryAlertDays}-Day Window)
            </span>
          </div>
          <div className="divide-y divide-orange-100">
            {expiringSoon.map((med) => {
              const days = getDaysUntilExpiry(med.expiryDate);
              return (
                <div key={med.id} className="p-4 flex items-start gap-3 text-xs">
                  <Clock className="w-4 h-4 text-orange-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900">
                      Warning! {med.quantity} units of {med.name} will expire in {days} days.
                    </p>
                    <p className="text-orange-800 mt-0.5">
                      Please sell or manage the stock before the expiry date ({med.expiryDate} · Batch{' '}
                      <span className="font-mono">{med.batchNumber}</span>).
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Low Stock Alerts (Yellow) */}
      {lowStock.length > 0 && (
        <section className="bg-white border border-amber-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
            <span className="text-sm font-bold text-amber-900">
              Low-Stock Alerts ({pendingApprovals.length} Pending Owner Approval)
            </span>
            <button
              type="button"
              onClick={onGoToOrders}
              className="text-xs font-semibold text-amber-900 hover:underline"
            >
              Review Reorders
            </button>
          </div>
          <div className="divide-y divide-amber-100">
            {lowStock.map((med) => (
              <div key={med.id} className="p-4 flex items-start gap-3 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">
                    {med.name} stock is running low. Only {med.quantity} units are remaining. Do you want to reorder?
                  </p>
                  <p className="text-amber-800 mt-0.5">
                    Minimum threshold: {med.minStockLevel} units · Supplier: {med.supplierName}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {expired.length === 0 && expiringSoon.length === 0 && lowStock.length === 0 && (
        <div className="bg-white border border-emerald-200 rounded-xl p-8 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-900">All Stock Levels &amp; Expiry Windows Nominal</p>
          <p className="text-xs text-slate-600 mt-1">
            No low-stock, expiring, or expired medicine alerts at this time.
          </p>
        </div>
      )}
    </div>
  );
}
