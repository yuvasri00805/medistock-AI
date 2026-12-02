import { useState } from 'react';
import { Download } from 'lucide-react';
import type {
  Medicine,
  ReorderRequest,
  SaleRecord,
  StockMovement,
} from '../types/pharmacy';
import {
  downloadCsv,
  formatCurrency,
  formatTimestamp,
  getDaysUntilExpiry,
  isExpiredMedicine,
  isExpiringSoon,
  timestampToMillis,
} from '../utils/inventoryLogic';

interface ReportsViewProps {
  medicines: Medicine[];
  sales: SaleRecord[];
  orders: ReorderRequest[];
  movements: StockMovement[];
  expiryAlertDays: number;
}

export function ReportsView({
  medicines,
  sales,
  orders,
  movements,
  expiryAlertDays,
}: ReportsViewProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const now = Date.now();
  const windowMs =
    period === 'daily'
      ? 24 * 60 * 60 * 1000
      : period === 'weekly'
        ? 7 * 24 * 60 * 60 * 1000
        : 30 * 24 * 60 * 60 * 1000;

  const filteredSales = sales.filter((s) => now - timestampToMillis(s.soldAt) <= windowMs);
  const filteredMovements = movements.filter((m) => now - timestampToMillis(m.createdAt) <= windowMs);

  const revenue = filteredSales.reduce((sum, s) => sum + s.totalAmount, 0);
  const unitsSold = filteredSales.reduce((sum, s) => sum + s.quantitySold, 0);

  const expiryList = medicines
    .filter((m) => isExpiredMedicine(m) || isExpiringSoon(m, expiryAlertDays))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const pendingOrders = orders.filter(
    (o) => o.status === 'pending_approval' || o.status === 'ordered'
  );
  const completedOrders = orders.filter((o) => o.status === 'delivered');

  const handleExportStockCsv = () => {
    downloadCsv(
      `medistock-inventory-${period}.csv`,
      ['Medicine', 'Category', 'Barcode', 'Batch', 'Mfg Date', 'Expiry Date', 'Qty', 'Min Stock', 'Unit Price', 'Supplier'],
      medicines.map((m) => [
        m.name,
        m.category,
        m.barcode,
        m.batchNumber,
        m.mfgDate,
        m.expiryDate,
        m.quantity,
        m.minStockLevel,
        m.unitPrice,
        m.supplierName,
      ])
    );
  };

  const handleExportSalesCsv = () => {
    downloadCsv(
      `medistock-sales-${period}.csv`,
      ['Sold At', 'Medicine', 'Batch', 'Barcode', 'Qty Sold', 'Unit Price', 'Total Amount', 'Reference'],
      filteredSales.map((s) => [
        formatTimestamp(s.soldAt),
        s.medicineName,
        s.batchNumber,
        s.barcode,
        s.quantitySold,
        s.unitPrice,
        s.totalAmount,
        s.customerNote ?? '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Reports &amp; Analytics
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Daily, weekly, and monthly sales velocity, stock movements, expiry exposure, and supplier orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  period === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportStockCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Stock CSV
          </button>
          <button
            type="button"
            onClick={handleExportSalesCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Sales CSV
          </button>
        </div>
      </div>

      {/* Period Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Sales Revenue ({period})</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatCurrency(revenue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Units Dispensed ({period})</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {unitsSold}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Pending / Active Orders</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {pendingOrders.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Completed Orders</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {completedOrders.length}
          </p>
        </div>
      </div>

      {/* Sales & Stock Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Medicine Sales ({filteredSales.length})
            </h2>
          </div>
          {filteredSales.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">No sales recorded in this {period} window.</div>
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">Medicine</th>
                    <th className="py-2.5 px-3 font-medium text-right">Qty</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total</th>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSales.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{s.medicineName}</p>
                        <p className="text-slate-500 font-mono">Batch {s.batchNumber}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {s.quantitySold}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                        {formatCurrency(s.totalAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{formatTimestamp(s.soldAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Stock Movements Ledger ({filteredMovements.length})
            </h2>
          </div>
          {filteredMovements.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">No stock movements recorded in this {period} window.</div>
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">Medicine / Note</th>
                    <th className="py-2.5 px-3 font-medium">Type</th>
                    <th className="py-2.5 px-3 font-medium text-right">Delta</th>
                    <th className="py-2.5 px-4 font-medium text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMovements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{m.medicineName}</p>
                        <p className="text-slate-500">{m.note || `Batch ${m.batchNumber}`}</p>
                      </td>
                      <td className="py-2.5 px-3 capitalize text-slate-700">{m.type}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                          m.quantityDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {m.newQuantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Expiry Report & Supplier Orders Report */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Expiry Exposure Report ({expiryList.length})
            </h2>
          </div>
          {expiryList.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">No batches expired or nearing expiry.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">Medicine</th>
                    <th className="py-2.5 px-3 font-medium">Expiry Date</th>
                    <th className="py-2.5 px-3 font-medium text-right">Units</th>
                    <th className="py-2.5 px-4 font-medium text-right">Value at Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expiryList.map((m) => {
                    const days = getDaysUntilExpiry(m.expiryDate);
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 px-4">
                          <p className="font-semibold text-slate-900">{m.name}</p>
                          <p className="text-slate-500 font-mono">Batch {m.batchNumber}</p>
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono tabular-nums ${
                            days <= 0 ? 'text-red-700 font-semibold' : 'text-orange-700'
                          }`}
                        >
                          {m.expiryDate} ({days <= 0 ? 'Expired' : `${days}d`})
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {m.quantity}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatCurrency(m.quantity * m.unitPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Pending &amp; Completed Supplier Orders ({orders.length})
            </h2>
          </div>
          {orders.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">No supplier orders recorded yet.</div>
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">Medicine / Supplier</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium text-right">Qty</th>
                    <th className="py-2.5 px-4 font-medium text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{o.medicineName}</p>
                        <p className="text-slate-500">{o.supplierName}</p>
                      </td>
                      <td className="py-2.5 px-3 capitalize text-slate-700">
                        {o.status.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {o.orderedQuantity}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(o.estimatedCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
