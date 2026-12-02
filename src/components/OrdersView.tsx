import { useState } from 'react';
import {
  Check,
  Loader2,
  PackageCheck,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { fetchInventoryInsights } from '../services/aiService';
import {
  approveReorderRequest,
  createManualReorderRequest,
  markOrderDelivered,
  rejectReorderRequest,
} from '../services/pharmacyService';
import type {
  AIInventoryInsights,
  Medicine,
  ReorderRequest,
  SaleRecord,
} from '../types/pharmacy';
import { formatCurrency, formatTimestamp } from '../utils/inventoryLogic';

interface OrdersViewProps {
  ownerId: string;
  medicines: Medicine[];
  orders: ReorderRequest[];
  sales: SaleRecord[];
  expiryAlertDays: number;
}

export function OrdersView({
  ownerId,
  medicines,
  orders,
  sales,
  expiryAlertDays,
}: OrdersViewProps) {
  const [filter, setFilter] = useState<'all' | 'pending_approval' | 'ordered' | 'delivered' | 'rejected'>('all');
  const [qtyEdits, setQtyEdits] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [insights, setInsights] = useState<AIInventoryInsights | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = orders.filter((o) => (filter === 'all' ? true : o.status === filter));

  const handleAnalyzeSeasonal = async () => {
    setLoadingInsights(true);
    setError(null);
    try {
      const result = await fetchInventoryInsights(medicines, sales, expiryAlertDays);
      setInsights(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run AI reorder analysis.');
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleApprove = async (order: ReorderRequest) => {
    setBusyId(order.id);
    setError(null);
    try {
      const qty = qtyEdits[order.id] ?? order.orderedQuantity;
      await approveReorderRequest(order, qty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (orderId: string) => {
    setBusyId(orderId);
    setError(null);
    try {
      await rejectReorderRequest(orderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelivered = async (order: ReorderRequest) => {
    setBusyId(order.id);
    setError(null);
    try {
      await markOrderDelivered(ownerId, order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark order delivered.');
    } finally {
      setBusyId(null);
    }
  };

  const handleQueueRecommendation = async (
    medicineId: string,
    suggestedQty: number,
    rationale: string
  ) => {
    const med = medicines.find((m) => m.id === medicineId);
    if (!med) return;
    setError(null);
    try {
      await createManualReorderRequest(ownerId, med, suggestedQty, rationale);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to queue reorder request.');
    }
  };

  const statusLabel = (status: ReorderRequest['status']) => {
    switch (status) {
      case 'pending_approval':
        return <span className="text-amber-700 font-semibold">Pending Approval</span>;
      case 'ordered':
        return <span className="text-sky-700 font-semibold">Ordered with Supplier</span>;
      case 'delivered':
        return <span className="text-emerald-700 font-semibold">Delivered &amp; Restocked</span>;
      case 'rejected':
        return <span className="text-slate-500 font-medium">Rejected</span>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Smart Supplier Reordering
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Every low-stock reorder requires owner approval before being placed with the supplier.
          </p>
        </div>

        <button
          type="button"
          disabled={loadingInsights || medicines.length === 0}
          onClick={handleAnalyzeSeasonal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
        >
          {loadingInsights ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {loadingInsights ? 'Analyzing Sales Trends...' : 'AI Seasonal Reorder Quantities'}
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      {insights && insights.stockoutForecasts.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              AI Suggested Reorder Quantities (Based on Sales Velocity &amp; Seasonal Trends)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">{insights.summary}</p>
          </div>
          <div className="divide-y divide-slate-200">
            {insights.stockoutForecasts.map((f) => {
              const alreadyActive = orders.some(
                (o) =>
                  o.medicineId === f.medicineId &&
                  (o.status === 'pending_approval' || o.status === 'ordered')
              );
              return (
                <div
                  key={f.medicineId}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {f.medicineName} · Suggested Reorder:{' '}
                      <span className="font-mono">{f.suggestedReorderQty} units</span>
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {f.seasonalTrendNote} · {f.rationale}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyActive}
                    onClick={() =>
                      handleQueueRecommendation(
                        f.medicineId,
                        f.suggestedReorderQty,
                        `${f.seasonalTrendNote}: ${f.rationale}`
                      )
                    }
                    className="px-3 py-1.5 font-semibold text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-50 disabled:opacity-40 whitespace-nowrap"
                  >
                    {alreadyActive ? 'Active Order Exists' : 'Create Approval Request'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            { id: 'all', label: 'All Orders' },
            { id: 'pending_approval', label: 'Pending Approval' },
            { id: 'ordered', label: 'In Transit / Ordered' },
            { id: 'delivered', label: 'Delivered' },
            { id: 'rejected', label: 'Rejected' },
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

      {/* Orders List */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No supplier reorder requests in this category.
          </div>
        ) : (
          filtered.map((order) => {
            const editableQty = qtyEdits[order.id] ?? order.orderedQuantity;
            return (
              <div key={order.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {statusLabel(order.status)}
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500">
                      Created {formatTimestamp(order.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {order.status === 'pending_approval'
                      ? `${order.medicineName} stock is running low. Only ${order.currentStock} units are remaining. Do you want to reorder?`
                      : `${order.medicineName} · Batch ${order.batchNumber}`}
                  </p>
                  <p className="text-xs text-slate-600">
                    Supplier: <strong>{order.supplierName}</strong> ({order.supplierContact}) ·
                    Suggested: <span className="font-mono">{order.suggestedQuantity}</span> · Total
                    Est.:{' '}
                    <span className="font-mono font-semibold">
                      {formatCurrency(editableQty * order.unitPrice)}
                    </span>
                  </p>
                  {order.aiReason && (
                    <p className="text-xs text-slate-500">{order.aiReason}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {order.status === 'pending_approval' && (
                    <>
                      <div className="flex items-center gap-1.5 mr-2">
                        <label className="text-xs text-slate-600">Qty:</label>
                        <input
                          type="number"
                          min={1}
                          max={100000}
                          value={editableQty}
                          onChange={(e) =>
                            setQtyEdits((prev) => ({
                              ...prev,
                              [order.id]: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleApprove(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve Order
                      </button>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleReject(order.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject Order
                      </button>
                    </>
                  )}

                  {order.status === 'ordered' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleDelivered(order)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Mark Delivered (+{order.orderedQuantity} units)
                    </button>
                  )}

                  {order.status === 'delivered' && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                      <PackageCheck className="w-4 h-4" />
                      Delivered {formatTimestamp(order.deliveredAt)}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
