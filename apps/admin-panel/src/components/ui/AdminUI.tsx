import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Search,
  Inbox,
  CheckCircle2,
  AlertCircle,
  Info,
} from 'lucide-react';

const TONE_MAP: Record<string, string> = {
  green: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  solidGreen: 'bg-emerald-800 text-white border-emerald-800',
  amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  red: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  blue: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export function StatusBadge({
  status,
  tone,
}: {
  status: string;
  tone?: 'green' | 'solidGreen' | 'amber' | 'red' | 'blue' | 'slate';
}) {
  let resolved = tone;
  if (!resolved) {
    const s = status.toLowerCase();
    if (
      s.includes('approv') ||
      s.includes('active') ||
      s.includes('confirm') ||
      s.includes('complet') ||
      s.includes('success') ||
      s.includes('paid') ||
      s.includes('resolv') ||
      s.includes('publish') ||
      s.includes('process') ||
      s.includes('healthy')
    ) {
      resolved = 'green';
    } else if (
      s.includes('pend') ||
      s.includes('review') ||
      s.includes('correct') ||
      s.includes('progress') ||
      s.includes('upcom') ||
      s.includes('resched') ||
      s.includes('open') ||
      s.includes('sched') ||
      s.includes('draft') ||
      s.includes('invest') ||
      s.includes('medium')
    ) {
      resolved = 'amber';
    } else if (
      s.includes('reject') ||
      s.includes('suspend') ||
      s.includes('cancel') ||
      s.includes('fail') ||
      s.includes('high') ||
      s.includes('hidden') ||
      s.includes('pause')
    ) {
      resolved = 'red';
    } else if (s.includes('refund') || s.includes('ongoing')) {
      resolved = 'blue';
    } else {
      resolved = 'slate';
    }
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${TONE_MAP[resolved]}`}
    >
      {status}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

function useAnimatedDisplayValue(value: string | number): string | number {
  const [display, setDisplay] = useState<string | number>(value);

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    let numericTarget: number | null = null;
    let isRupee = false;
    if (typeof value === 'number' && Number.isFinite(value)) {
      numericTarget = value;
    } else if (typeof value === 'string') {
      const m = value.match(/^(₹)?([\d,]+)$/);
      if (m) {
        isRupee = Boolean(m[1]);
        numericTarget = Number(m[2].replace(/,/g, ''));
      }
    }

    if (numericTarget === null || numericTarget <= 0) {
      setDisplay(value);
      return;
    }

    const start = performance.now();
    const duration = 520;
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(numericTarget! * eased);
      setDisplay(isRupee ? `₹${current.toLocaleString('en-IN')}` : current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return display;
}

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  iconClassName,
  trend,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  iconClassName?: string;
  trend?: string;
  onClick?: () => void;
}) {
  const animatedVal = useAnimatedDisplayValue(value);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`admin-card p-4 text-left w-full ${
        onClick ? 'hover:border-[#00C99A] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] transition-all duration-200 cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        {Icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-xs ${
              iconClassName || 'bg-emerald-50 text-emerald-800 border-emerald-200/70 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
            }`}
          >
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
      </div>
      <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">{animatedVal}</div>
      {(hint || trend) && (
        <div className="mt-1 flex items-center justify-between text-[11px]">
          {hint && <span className="text-slate-500 dark:text-slate-400">{hint}</span>}
          {trend && <span className="font-semibold text-emerald-700 dark:text-emerald-400">{trend}</span>}
        </div>
      )}
    </Tag>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F1B]/55 p-4 backdrop-blur-[2px]">
      <div
        className={`rpm-dialog-surface rpm-dialog-enter relative flex max-h-[90vh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl`}
      >
        <div className="rpm-dialog-header flex items-start justify-between px-5 py-4 text-white">
          <div>
            <h2 className="font-display text-base font-bold text-white">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#DDF8EC]/90">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/20 bg-white/10 p-1.5 text-[#DDF8EC] hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function DetailDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0B1F1B]/50 backdrop-blur-[2px]">
      <div className="rpm-dialog-surface rpm-drawer-enter flex h-full w-full max-w-lg flex-col border-l-2 border-[#00C99A]">
        <div className="rpm-dialog-header flex items-start justify-between px-5 py-4 text-white">
          <div>
            <h2 className="font-display text-base font-bold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#DDF8EC]/90">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg border border-white/20 bg-white/10 p-1.5 text-[#DDF8EC] hover:bg-white/20 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right';
}

export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = 'Search records...',
  searchText,
  pageSize = 6,
  extraControls,
  emptyMessage = 'No matching records found.',
}: {
  data: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
  searchText?: (row: T) => string;
  pageSize?: number;
  extraControls?: React.ReactNode;
  emptyMessage?: string;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = data;
    if (q && searchText) {
      rows = data.filter((r) => searchText(r).toLowerCase().includes(q));
    }
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        const fn = col.sortValue;
        rows = [...rows].sort((a, b) => {
          const av = fn(a);
          const bv = fn(b);
          if (av < bv) return sortAsc ? -1 : 1;
          if (av > bv) return sortAsc ? 1 : -1;
          return 0;
        });
      }
    }
    return rows;
  }, [data, query, searchText, sortKey, sortAsc, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSort = (key: string) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <div className="admin-card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800 p-4 sm:flex-row sm:items-center sm:justify-between">
        {searchText ? (
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-700"
            />
          </div>
        ) : (
          <div />
        )}
        {extraControls && <div className="flex flex-wrap items-center gap-2">{extraControls}</div>}
      </div>

      {pageRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Inbox className="h-7 w-7 text-slate-300 dark:text-slate-600" />
          <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">{emptyMessage}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={`px-4 py-3 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}
                  >
                    {c.sortValue ? (
                      <button
                        onClick={() => handleSort(c.key)}
                        className="inline-flex items-center gap-1 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                      >
                        <span>{c.header}</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pageRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-colors">
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-3 text-slate-700 dark:text-slate-300 ${c.align === 'right' ? 'text-right' : ''}`}
                    >
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Showing {pageRows.length} of {filtered.length} record(s)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="px-2 font-medium">
            Page {safePage} / {totalPages}
          </span>
          <button
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function MiniBarChart({
  data,
  unitPrefix = '',
}: {
  data: { label: string; value: number }[];
  unitPrefix?: string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-2.5 h-36 pt-4">
      {data.map((d) => {
        const pct = Math.max(8, Math.round((d.value / max) * 100));
        return (
          <div key={d.label} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
            <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
              {unitPrefix}
              {d.value.toLocaleString('en-IN')}
            </span>
            <div className="w-full max-w-[34px] flex-1 flex items-end">
              <div
                style={{ height: `${pct}%` }}
                className="w-full rounded-t-lg bg-emerald-700 hover:bg-emerald-600 transition-all"
              />
            </div>
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full">
              {d.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ToastList({
  toasts,
  onDismiss,
}: {
  toasts: { id: string; message: string; type: 'success' | 'error' | 'info' }[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex max-w-sm items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            t.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : t.type === 'info'
                ? 'border-emerald-200 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100'
                : 'border-emerald-800 bg-emerald-900 text-white'
          }`}
        >
          {t.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          ) : t.type === 'info' ? (
            <Info className="h-4 w-4 shrink-0 text-emerald-700" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-200" />
          )}
          <span className="leading-relaxed">{t.message}</span>
          <button onClick={() => onDismiss(t.id)} className="ml-auto opacity-70 hover:opacity-100 cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
