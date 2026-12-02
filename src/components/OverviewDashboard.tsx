import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Loader2,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { fetchInventoryInsights } from '../services/aiService';
import {
  approveReorderRequest,
  createManualReorderRequest,
  rejectReorderRequest,
} from '../services/pharmacyService';
import type {
  AIInventoryInsights,
  Medicine,
  ReorderRequest,
  SaleRecord,
} from '../types/pharmacy';
import {
  formatCurrency,
  getDaysUntilExpiry,
  isExpiredMedicine,
  isExpiringSoon,
  isLowStock,
} from '../utils/inventoryLogic';

interface OverviewDashboardProps {
  ownerId: string;
  medicines: Medicine[];
  orders: ReorderRequest[];
  sales: SaleRecord[];
  expiryAlertDays: number;
  onNavigate: (tab: 'overview' | 'inventory' | 'orders' | 'alerts' | 'reports' | 'settings') => void;
  onOpenAiScanner: () => void;
  onOpenBarcodeScanner: () => void;
  onOpenDispense: () => void;
}

export function OverviewDashboard({
  ownerId,
  medicines,
  orders,
  sales,
  expiryAlertDays,
  onNavigate,
  onOpenAiScanner,
  onOpenBarcodeScanner,
  onOpenDispense,
}: OverviewDashboardProps) {
  const [insights, setInsights] = useState<AIInventoryInsights | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const expiredMedicines = medicines.filter((m) => isExpiredMedicine(m));
  const availableMedicines = medicines.filter((m) => !isExpiredMedicine(m));
  const availableStockUnits = availableMedicines.reduce((sum, m) => sum + m.quantity, 0);
  const lowStockMedicines = availableMedicines.filter((m) => isLowStock(m));
  const expiringSoonMedicines = availableMedicines.filter((m) =>
    isExpiringSoon(m, expiryAlertDays)
  );

  const pendingApprovalOrders = orders.filter((o) => o.status === 'pending_approval');
  const activeOrders = orders.filter((o) => o.status === 'ordered');
  const completedOrders = orders.filter((o) => o.status === 'delivered');

  const handleLoadInsights = async () => {
    setLoadingInsights(true);
    setInsightsError(null);
    try {
      const data = await fetchInventoryInsights(medicines, sales, expiryAlertDays);
      setInsights(data);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Unable to fetch AI forecast.');
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleApprove = async (order: ReorderRequest) => {
    setBusyOrderId(order.id);
    try {
      await approveReorderRequest(order, order.orderedQuantity);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleReject = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await rejectReorderRequest(orderId);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleQueueFromInsight = async (
    medicineId: string,
    suggestedQty: number,
    rationale: string
  ) => {
    const med = medicines.find((m) => m.id === medicineId);
    if (!med) return;
    await createManualReorderRequest(ownerId, med, suggestedQty, rationale);
    onNavigate('orders');
  };

  const kpis = [
    { label: 'Total Medicines', value: medicines.length, tone: 'text-slate-900' },
    { label: 'Available Stock', value: availableStockUnits, tone: 'text-emerald-700' },
    { label: 'Low Stock', value: lowStockMedicines.length, tone: 'text-amber-700' },
    { label: 'Nearing Expiry', value: expiringSoonMedicines.length, tone: 'text-orange-700' },
    { label: 'Expired Batches', value: expiredMedicines.length, tone: 'text-red-700' },
    {
      label: 'Pending Orders',
      value: pendingApprovalOrders.length + activeOrders.length,
      tone: 'text-slate-900',
    },
    { label: 'Completed Orders', value: completedOrders.length, tone: 'text-emerald-700' },
  ];

  return (
    <div className="space-y-8">
      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Pharmacy Overview</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Real-time stock levels, expiry monitoring, and approval-gated supplier orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAiScanner}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            AI Pack / Invoice Scan
          </button>
          <button
            type="button"
            onClick={onOpenBarcodeScanner}
            className="px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Scan Barcode
          </button>
          <button
            type="button"
            onClick={onOpenDispense}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Dispense Sale
          </button>
        </div>
      </div>

      {/* 7-Metric KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-lg px-4 py-3.5"
          >
            <p className="text-xs text-slate-500 truncate">{kpi.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${kpi.tone}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Two-Column Core Operational Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Approval-Gated Smart Reordering Queue */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Smart Reordering · Owner Approval Queue
              </h2>
              <p className="text-xs text-slate-600">
                Orders are never sent to suppliers without your explicit approval.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              All Orders
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {pendingApprovalOrders.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No pending reorder approvals. Low-stock alerts will appear here automatically when any medicine reaches its minimum threshold.
              </div>
            ) : (
              pendingApprovalOrders.map((order) => (
                <div key={order.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {order.medicineName} stock is running low. Only {order.currentStock} units are remaining. Do you want to reorder?
                      </p>
                      <p className="text-xs text-slate-600">
                        Batch <span className="font-mono">{order.batchNumber}</span> · Supplier:{' '}
                        {order.supplierName} · Qty:{' '}
                        <span className="font-mono font-semibold">{order.orderedQuantity}</span>{' '}
                        units · Est.{' '}
                        <span className="font-mono font-semibold">
                          {formatCurrency(order.estimatedCost)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyOrderId === order.id}
                      onClick={() => handleApprove(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve Order
                    </button>
                    <button
                      type="button"
                      disabled={busyOrderId === order.id}
                      onClick={() => handleReject(order.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject Order
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Expiry Date Warnings & Expired Separation */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Expiry Alerts</h2>
              <p className="text-xs text-slate-600">
                Warning window: {expiryAlertDays} days before expiry
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap"
            >
              View Alerts
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {expiredMedicines.slice(0, 3).map((med) => (
              <div key={med.id} className="p-4 bg-red-50/40 flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-red-800">
                    Expired · {med.name} ({med.quantity} units)
                  </p>
                  <p className="text-red-700">
                    Batch <span className="font-mono">{med.batchNumber}</span> expired on{' '}
                    <span className="font-mono">{med.expiryDate}</span>. Separated from sellable stock.
                  </p>
                </div>
              </div>
            ))}

            {expiringSoonMedicines.slice(0, 5).map((med) => {
              const days = getDaysUntilExpiry(med.expiryDate);
              return (
                <div key={med.id} className="p-4 bg-orange-50/30 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-orange-700 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-orange-900">
                      Warning! {med.quantity} units of {med.name} will expire in {days} days.
                    </p>
                    <p className="text-orange-800">
                      Please sell or manage the stock before {med.expiryDate} (Batch{' '}
                      <span className="font-mono">{med.batchNumber}</span>).
                    </p>
                  </div>
                </div>
              );
            })}

            {expiredMedicines.length === 0 && expiringSoonMedicines.length === 0 && (
              <div className="p-6 text-sm text-slate-500">
                All active batches are outside the {expiryAlertDays}-day expiry warning window.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* AI Stock Monitoring & Expiry Prediction Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              AI Stock Monitoring &amp; Expiry Forecast
            </h2>
            <p className="text-xs text-slate-600">
              Analyzes live inventory quantities, expiry windows, and historical sales velocity to suggest reorder quantities.
            </p>
          </div>

          <button
            type="button"
            disabled={loadingInsights || medicines.length === 0}
            onClick={handleLoadInsights}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            {loadingInsights ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {loadingInsights ? 'Analyzing Inventory...' : 'Run AI Forecast'}
          </button>
        </div>

        {insightsError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {insightsError}
          </div>
        )}

        {insights && (
          <div className="space-y-4 pt-2 border-t border-slate-200">
            <p className="text-sm text-slate-800">{insights.summary}</p>

            {insights.stockoutForecasts.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-4 font-medium">Medicine</th>
                      <th className="py-2 px-3 font-medium">Est. Stockout</th>
                      <th className="py-2 px-3 font-medium">Suggested Qty</th>
                      <th className="py-2 px-3 font-medium">Seasonal / Velocity Note</th>
                      <th className="py-2 pl-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {insights.stockoutForecasts.map((f) => (
                      <tr key={f.medicineId}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900">
                          {f.medicineName}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-amber-800">
                          {f.daysUntilStockout} days ({f.riskLevel})
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-900">
                          {f.suggestedReorderQty} units
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {f.seasonalTrendNote} · {f.rationale}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              handleQueueFromInsight(
                                f.medicineId,
                                f.suggestedReorderQty,
                                `${f.seasonalTrendNote}: ${f.rationale}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-50 whitespace-nowrap"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            Queue Approval
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
