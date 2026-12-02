import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { StockStatusLevel } from '../types/pharmacy';

interface StatusIndicatorProps {
  status: StockStatusLevel;
  detail?: string;
}

const STATUS_META: Record<
  StockStatusLevel,
  { label: string; textClass: string; Icon: typeof CheckCircle2 }
> = {
  sufficient: {
    label: 'Sufficient Stock',
    textClass: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  low_stock: {
    label: 'Low Stock',
    textClass: 'text-amber-700',
    Icon: AlertTriangle,
  },
  expiring_soon: {
    label: 'Expiry Approaching',
    textClass: 'text-orange-700',
    Icon: Clock,
  },
  expired: {
    label: 'Expired',
    textClass: 'text-red-700',
    Icon: XCircle,
  },
};

export function StatusIndicator({ status, detail }: StatusIndicatorProps) {
  const { label, textClass, Icon } = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{detail ? `${label} · ${detail}` : label}</span>
    </span>
  );
}
