import { useState } from 'react';
import { useAdmin } from '../context/AdminContext';
import type { Booking, BookingStatus, PaymentStatus } from '../types/admin';
import { PageHeader, StatusBadge, DataTable, type ColumnDef, DetailDrawer } from '../components/ui/AdminUI';

export type BookingViewMode =
  | 'all'
  | 'today'
  | 'pending'
  | 'upcoming'
  | 'in-progress'
  | 'completed'
  | 'cancelled-rescheduled'
  | 'disputes';

const TITLES: Record<BookingViewMode, string> = {
  all: 'All Bookings',
  today: "Today's Bookings",
  pending: 'Pending Confirmation',
  upcoming: 'Upcoming Bookings',
  'in-progress': 'In Progress',
  completed: 'Completed Bookings',
  'cancelled-rescheduled': 'Cancelled & Rescheduled',
  disputes: 'Disputes & Issues',
};

export function BookingsOpsPage({ view }: { view: BookingViewMode }) {
  const { bookings, updateBooking, hasPermission } = useAdmin();
  const [selected, setSelected] = useState<Booking | null>(null);
  const [nextBookingStatus, setNextBookingStatus] = useState<BookingStatus>('Confirmed');
  const [nextPaymentStatus, setNextPaymentStatus] = useState<PaymentStatus>('Collected');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');

  const filtered = bookings.filter((b) => {
    if (view === 'today') return b.isToday;
    if (view === 'pending') return ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus);
    if (view === 'upcoming') return b.bookingStatus === 'Confirmed';
    if (view === 'in-progress') return b.bookingStatus === 'In Progress';
    if (view === 'completed') return b.bookingStatus === 'Completed';
    if (view === 'cancelled-rescheduled') return ['Cancelled', 'Rescheduled', 'Rejected', 'No-show'].includes(b.bookingStatus);
    if (view === 'disputes') return b.bookingStatus === 'Disputed' || Boolean(b.disputeReason);
    return true;
  });

  const openDrawer = (b: Booking) => {
    setSelected(b);
    setNextBookingStatus(b.bookingStatus);
    setNextPaymentStatus(b.paymentStatus);
    setNotes(b.adminNotes);
    setReason('');
  };

  const columns: ColumnDef<Booking>[] = [
    {
      key: 'id',
      header: 'Booking ID & Model',
      sortValue: (r) => r.bookingId,
      render: (r) => (
        <div>
          <span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">{r.bookingId}</span>
          <div className="text-[11px] text-slate-500">{r.bookingModel} • {r.deliveryMode}</div>
          {r.quotationStatus && <StatusBadge status={`Quote: ${r.quotationStatus}`} tone="amber" />}
        </div>
      ),
    },
    {
      key: 'parties',
      header: 'Customer ↔ Provider',
      render: (r) => (
        <div>
          <div className="font-semibold">{r.customerName}</div>
          <div className="text-[11px] text-slate-500">{r.providerName} • {r.serviceName}</div>
        </div>
      ),
    },
    {
      key: 'when',
      header: 'Schedule & Locality',
      render: (r) => (
        <div>
          <div className="font-medium">{r.date} • {r.time}</div>
          <div className="text-[11px] text-slate-500">{r.locality} ({r.durationMins}m)</div>
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Price & Payment (Independent)',
      sortValue: (r) => r.finalPrice,
      render: (r) => (
        <div>
          <strong>₹{r.finalPrice.toLocaleString('en-IN')}</strong>
          <div className="mt-0.5"><StatusBadge status={`Pay: ${r.paymentStatus}`} /></div>
        </div>
      ),
    },
    { key: 'status', header: 'Booking Status', render: (r) => <StatusBadge status={r.bookingStatus} /> },
    {
      key: 'actions',
      header: 'Manage',
      align: 'right',
      render: (r) => (
        <button onClick={() => openDrawer(r)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-50 cursor-pointer">
          Inspect / Update
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={TITLES[view]}
        subtitle="Booking status & payment status are tracked independently. Quotation requests remain unconfirmed until accepted."
      />

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search booking ID, customer, provider, locality..."
        searchText={(r) => `${r.bookingId} ${r.customerName} ${r.providerName} ${r.serviceName} ${r.locality}`}
      />

      <DetailDrawer open={!!selected} onClose={() => setSelected(null)} title={selected?.bookingId} subtitle={selected?.serviceName}>
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-1">
              <div>Customer: <strong>{selected.customerName}</strong></div>
              <div>Provider: <strong>{selected.providerName}</strong></div>
              <div>Model & Mode: <strong>{selected.bookingModel}</strong> | <strong>{selected.deliveryMode}</strong></div>
              <div>Location / Meeting: {selected.locationOrMeeting}</div>
              {selected.quotationStatus && (
                <div className="text-amber-700 dark:text-amber-300 font-semibold pt-1">
                  Quotation Workflow: {selected.quotationStatus} (Quote ₹{selected.quotedPrice})
                </div>
              )}
              {selected.disputeReason && (
                <div className="text-rose-600 font-semibold pt-1">Dispute: {selected.disputeReason}</div>
              )}
            </div>

            {hasPermission('booking.manage') && (
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
                <div className="font-bold">Update Booking / Payment Lifecycle</div>
                <div>
                  <label className="block font-semibold mb-1">Booking Status</label>
                  <select value={nextBookingStatus} onChange={(e) => setNextBookingStatus(e.target.value as BookingStatus)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                    {(['Requested', 'Awaiting Provider Response', 'Confirmed', 'In Progress', 'Completed', 'Rejected', 'Cancelled', 'Rescheduled', 'No-show', 'Disputed'] as BookingStatus[]).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payment Status (Independent)</label>
                  <select value={nextPaymentStatus} onChange={(e) => setNextPaymentStatus(e.target.value as PaymentStatus)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                    {(['Unpaid', 'Pending', 'Collected', 'Partially Refunded', 'Refunded'] as PaymentStatus[]).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Admin Notes</label>
                  <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Audit Reason (Required)</label>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this booking being updated?" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
                </div>
                <button
                  disabled={!reason.trim()}
                  onClick={() => {
                    updateBooking(
                      selected.id,
                      {
                        bookingStatus: nextBookingStatus,
                        paymentStatus: nextPaymentStatus,
                        adminNotes: notes,
                        quotationStatus:
                          selected.bookingModel === 'Quotation Request' && nextBookingStatus === 'Confirmed'
                            ? 'Customer Accepted'
                            : selected.quotationStatus,
                      },
                      reason.trim()
                    );
                    setSelected(null);
                  }}
                  className="w-full rounded-xl bg-emerald-800 py-2.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  Save Changes & Log Activity
                </button>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
