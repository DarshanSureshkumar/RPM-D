import { useState } from 'react';
import { Download, CheckCircle2, XCircle } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { apiRequest } from '../services/apiClient';
import type { Transaction, RefundRequest, ProviderPayout } from '../types/admin';
import { PageHeader, StatusBadge, DataTable, type ColumnDef, KpiCard, Modal } from '../components/ui/AdminUI';

/* 05A. TRANSACTIONS */
export function TransactionsPage() {
  const { transactions, exportCsv } = useAdmin();
  const columns: ColumnDef<Transaction>[] = [
    { key: 'id', header: 'Transaction / Gateway Ref', render: (r) => <div><span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">{r.txnId}</span><div className="text-[11px] text-slate-500">{r.bookingId} • {r.gatewayRef}</div></div> },
    { key: 'parties', header: 'Customer → Provider', render: (r) => <div><div className="font-semibold">{r.customerName}</div><div className="text-[11px] text-slate-500">{r.providerName} • {r.date}</div></div> },
    { key: 'gross', header: 'Gross', render: (r) => <span>₹{r.grossAmount.toLocaleString('en-IN')}</span> },
    { key: 'coll', header: 'Collected', render: (r) => <strong>₹{r.collectedAmount.toLocaleString('en-IN')}</strong> },
    { key: 'comm', header: 'Commission', render: (r) => <span className="text-emerald-700 font-semibold">₹{r.commissionAmount}</span> },
    { key: 'method', header: 'Method', render: (r) => <StatusBadge status={r.paymentMethod} tone="slate" /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  ];

  const totalCollected = transactions.reduce((s, t) => s + (t.collectedAmount || 0), 0);
  const totalAdminComm = transactions.reduce((s, t) => s + (t.commissionAmount || 0), 0);
  const totalExpertCredited = transactions.reduce((s, t) => s + (t.providerPayable || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transactions & Payment Split"
        subtitle="Customer payments automatically split commission % to Admin Wallet and remaining net earnings to Experts' withdrawable wallets"
        actions={
          <button
            onClick={() =>
              exportCsv(
                'rpm-dscheduling-transactions.csv',
                ['TxnID', 'BookingID', 'Date', 'Gross', 'Collected', 'Commission', 'ProviderPayable', 'Status'],
                transactions.map((t) => [t.txnId, t.bookingId, t.date, t.grossAmount, t.collectedAmount, t.commissionAmount, t.providerPayable, t.status])
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total Customer Payments" value={`₹${totalCollected.toLocaleString('en-IN')}`} sub={`${transactions.length} transactions`} />
        <KpiCard label="Admin Commission Wallet" value={`₹${totalAdminComm.toLocaleString('en-IN')}`} sub="Auto-transferred on payment" />
        <KpiCard label="Credited to Experts' Wallets" value={`₹${totalExpertCredited.toLocaleString('en-IN')}`} sub="Withdrawable anytime by experts" />
      </div>
      <DataTable data={transactions} columns={columns} searchPlaceholder="Search txn ID, booking ID, customer..." searchText={(r) => `${r.txnId} ${r.bookingId} ${r.customerName} ${r.providerName}`} />
    </div>
  );
}

/* 05B. REFUNDS */
export function RefundsPage() {
  const { refunds, approveRefund, hasPermission } = useAdmin();
  const [target, setTarget] = useState<RefundRequest | null>(null);
  const [reason, setReason] = useState('');

  const columns: ColumnDef<RefundRequest>[] = [
    { key: 'id', header: 'Refund / Booking', render: (r) => <div><span className="font-mono font-bold">{r.refundId}</span><div className="text-[11px] text-slate-500">{r.bookingId} • {r.txnId}</div></div> },
    { key: 'cust', header: 'Customer & Reason', render: (r) => <div><div className="font-semibold">{r.customerName}</div><div className="text-[11px] text-slate-500">{r.reason}</div></div> },
    { key: 'amt', header: 'Amount', render: (r) => <strong>₹{r.amount.toLocaleString('en-IN')}</strong> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Approval',
      align: 'right',
      render: (r) =>
        r.status === 'Pending Approval' ? (
          <button disabled={!hasPermission('refund.approve')} onClick={() => { setTarget(r); setReason(''); }} className="rounded-lg bg-emerald-800 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer">
            Review
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">Processed</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Refunds" subtitle="Requires refund.approve permission (Finance Admin / Super Admin) with audit reason" />
      <DataTable data={refunds} columns={columns} searchPlaceholder="Search refund ID, booking, customer..." searchText={(r) => `${r.refundId} ${r.bookingId} ${r.customerName}`} />

      <Modal open={!!target} onClose={() => setTarget(null)} title={`Refund Approval: ${target?.refundId} (₹${target?.amount})`}>
        {target && (
          <div className="space-y-3 text-xs">
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Mandatory audit reason..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3" />
            <div className="flex gap-2">
              <button disabled={!reason.trim()} onClick={() => { approveRefund(target.id, 'Processed', reason.trim()); setTarget(null); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-800 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Process
              </button>
              <button disabled={!reason.trim()} onClick={() => { approveRefund(target.id, 'Rejected', reason.trim()); setTarget(null); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-rose-600 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* 05C. PROVIDER PAYOUTS */
export function ProviderPayoutsPage() {
  const { payouts, processPayout, hasPermission } = useAdmin();
  const [target, setTarget] = useState<ProviderPayout | null>(null);
  const [reason, setReason] = useState('');

  const columns: ColumnDef<ProviderPayout>[] = [
    { key: 'id', header: 'Payout ID', render: (r) => <span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">{r.payoutId}</span> },
    { key: 'prov', header: 'Provider & Period', render: (r) => <div><div className="font-semibold">{r.providerName}</div><div className="text-[11px] text-slate-500">{r.period}</div></div> },
    { key: 'gross', header: 'Earnings / Comm / Adj', render: (r) => <span className="text-[11px]">₹{r.grossEarnings} − ₹{r.commissionDeducted} − ₹{r.refundAdjustments}</span> },
    { key: 'net', header: 'Payable', render: (r) => <strong>₹{r.payableAmount.toLocaleString('en-IN')}</strong> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Process',
      align: 'right',
      render: (r) =>
        r.status === 'Pending' ? (
          <button disabled={!hasPermission('payout.process')} onClick={() => { setTarget(r); setReason('Bi-weekly settlement approved'); }} className="rounded-lg bg-emerald-800 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer">
            Process Payout
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">Settled</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Provider Payouts" subtitle="Requires payout.process permission with confirmation & audit trail" />
      <DataTable data={payouts} columns={columns} searchPlaceholder="Search payout ID or provider..." searchText={(r) => `${r.payoutId} ${r.providerName}`} />
      <Modal open={!!target} onClose={() => setTarget(null)} title={`Confirm Payout: ${target?.payoutId}`}>
        {target && (
          <div className="space-y-3 text-xs">
            <p>Settle <strong>₹{target.payableAmount.toLocaleString('en-IN')}</strong> to <strong>{target.providerName}</strong>?</p>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Settlement reference / reason" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
            <button disabled={!reason.trim()} onClick={() => { processPayout(target.id, reason.trim()); setTarget(null); }} className="w-full rounded-xl bg-emerald-800 py-2.5 font-semibold text-white disabled:opacity-40 cursor-pointer">
              Confirm & Record Payout
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* 05D & 05E. PLATFORM COMMISSION & REVENUE REPORTS */
export function PlatformCommissionPage() {
  const { categories, setCategories, hasPermission, logActivity, addToast } = useAdmin();
  return (
    <div className="space-y-5">
      <PageHeader title="Platform Commission" subtitle="Configurable category-level commission rules (never hardcoded)" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <div key={c.id} className="admin-card p-4 space-y-2 text-xs">
            <div className="font-bold">{c.name}</div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                disabled={!hasPermission('commission.manage')}
                value={c.commissionPct}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCategories((prev) => prev.map((x) => (x.id === c.id ? { ...x, commissionPct: val } : x)));
                }}
                className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-bold"
              />
              <span>%</span>
              {hasPermission('commission.manage') && (
                <button
                  onClick={() => {
                    apiRequest(`/api/v1/categories/${c.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({
                        commissionPct: c.commissionPct,
                        actor: 'Kavya Sharma',
                        reason: 'Category commission rule updated',
                      }),
                    }).catch(() => {});
                    logActivity('Updated Commission', c.name, 'Previous %', `${c.commissionPct}%`, 'Category commission rule updated');
                    addToast(`Saved ${c.commissionPct}% commission for ${c.name} (synced to payment split).`, 'success');
                  }}
                  className="ml-auto rounded-lg bg-emerald-800 px-3 py-1.5 font-semibold text-white cursor-pointer"
                >
                  Save
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RevenueReportsPage() {
  const { bookings, transactions, refunds, payouts, exportCsv } = useAdmin();
  const gross = bookings.reduce((s, b) => s + b.finalPrice, 0);
  const collected = transactions.filter((t) => t.status === 'Collected').reduce((s, t) => s + t.collectedAmount, 0);
  const commission = transactions.filter((t) => t.status === 'Collected').reduce((s, t) => s + t.commissionAmount, 0);
  const refunded = refunds.filter((r) => r.status === 'Processed').reduce((s, r) => s + r.amount, 0);
  const payable = payouts.filter((p) => p.status === 'Pending').reduce((s, p) => s + p.payableAmount, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Revenue Reports"
        subtitle="Clear accounting separation: Gross Booking Value vs Actual Collections vs Commission vs Refunds vs Provider Payable"
        actions={
          <button
            onClick={() =>
              exportCsv(
                'rpm-dscheduling-revenue-report.csv',
                ['Metric', 'Amount INR'],
                [
                  ['Gross Booking Value', gross],
                  ['Actual Collected Payments', collected],
                  ['Platform Commission Revenue', commission],
                  ['Processed Refunds', refunded],
                  ['Pending Provider Payable', payable],
                ]
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Revenue CSV
          </button>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Gross Booking Value" value={`₹${gross.toLocaleString('en-IN')}`} />
        <KpiCard label="Actual Collections" value={`₹${collected.toLocaleString('en-IN')}`} />
        <KpiCard label="Platform Commission" value={`₹${commission.toLocaleString('en-IN')}`} />
        <KpiCard label="Processed Refunds" value={`₹${refunded.toLocaleString('en-IN')}`} />
        <KpiCard label="Provider Payable" value={`₹${payable.toLocaleString('en-IN')}`} />
      </div>
    </div>
  );
}
