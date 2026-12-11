import { useState, useMemo } from 'react';
import {
  Users,
  UserPlus,
  UserCheck,
  UserX,
  Star,
  Flag,
  EyeOff,
  RotateCcw,
  Bell,
  Send,
  CheckCheck,
  Calendar,
  ArrowUpRight,
  Download,
  Eye,
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import type { Customer, Booking, ReviewItem, CustomerNotificationItem } from '../types/admin';
import {
  PageHeader,
  KpiCard,
  StatusBadge,
  DataTable,
  DetailDrawer,
  Modal,
  type ColumnDef,
} from '../components/ui/AdminUI';

/* 1. CUSTOMER REGISTRATION OVERVIEW */
export function CustomerRegistrationOverviewPage() {
  const { customers, bookings, currentRole, exportCsv, addToast } = useAdmin();
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Restricted'>('All');
  const [dateFilter, setDateFilter] = useState<'All' | 'Dec 2026' | 'Nov 2026' | 'Oct 2026'>('All');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const canExport = currentRole === 'Super Admin' || currentRole === 'Operations Admin';

  const stats = useMemo(() => {
    const total = customers.length;
    const today = customers.filter((c) => c.registeredAt.includes('09 Dec') || c.registeredAt.includes('10 Dec')).length;
    const thisWeek = customers.filter((c) => c.registeredAt.includes('Dec 2026')).length;
    const thisMonth = customers.filter((c) => c.registeredAt.includes('Dec 2026') || c.registeredAt.includes('Nov 2026')).length;
    const active = customers.filter((c) => c.accountStatus === 'Active').length;
    const inactive = total - active;
    return { total, today, thisWeek, thisMonth, active, inactive };
  }, [customers]);

  const filtered = useMemo(() => {
    const list = customers.filter((c) => {
      if (statusFilter !== 'All' && c.accountStatus !== statusFilter) return false;
      if (dateFilter !== 'All' && !c.registeredAt.includes(dateFilter)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const da = Date.parse(a.registeredAt) || 0;
      const db = Date.parse(b.registeredAt) || 0;
      return sortOrder === 'newest' ? db - da : da - db;
    });
  }, [customers, statusFilter, dateFilter, sortOrder]);

  const columns: ColumnDef<Customer>[] = [
    { key: 'code', header: 'Customer ID', sortValue: (r) => r.code, render: (r) => <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-300">{r.code}</span> },
    { key: 'name', header: 'Customer Name', sortValue: (r) => r.name, render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'email', header: 'Email', render: (r) => <span className="text-slate-600 dark:text-slate-300">{r.email}</span> },
    { key: 'phone', header: 'Mobile Number', render: (r) => <span>{r.phone}</span> },
    { key: 'registeredAt', header: 'Registration Date', sortValue: (r) => r.registeredAt, render: (r) => <span>{r.registeredAt}</span> },
    {
      key: 'status',
      header: 'Account Status',
      render: (r) => <StatusBadge status={r.accountStatus === 'Restricted' ? 'Suspended' : r.accountStatus} />,
    },
    {
      key: 'actions',
      header: 'Profile',
      align: 'right',
      render: (r) => (
        <button
          onClick={() => setSelectedCustomer(r)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-50 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" /> View
        </button>
      ),
    },
  ];

  const handleExport = () => {
    if (!canExport) {
      addToast('Export restricted to Super Admin & Operations Admin roles.', 'error');
      return;
    }
    exportCsv(
      'customer-registrations.csv',
      ['Customer ID', 'Customer Name', 'Email', 'Mobile Number', 'Registration Date', 'Account Status'],
      filtered.map((c) => [c.code, c.name, c.email, c.phone, c.registeredAt, c.accountStatus])
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Registration Overview"
        subtitle="Essential customer registration numbers and basic account directory (sensitive credentials & payment data hidden)"
        actions={
          <button
            onClick={handleExport}
            disabled={!canExport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Registrations
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Total Registered" value={String(stats.total)} hint="All customer accounts" icon={Users} />
        <KpiCard label="New Today" value={String(stats.today)} hint="Recent sign-ups" icon={UserPlus} />
        <KpiCard label="New This Week" value={String(stats.thisWeek)} hint="Dec 2026 cohort" icon={UserPlus} />
        <KpiCard label="New This Month" value={String(stats.thisMonth)} hint="Active growth" icon={Calendar} />
        <KpiCard label="Active Customers" value={String(stats.active)} hint="Eligible to book" icon={UserCheck} />
        <KpiCard label="Inactive / Restricted" value={String(stats.inactive)} hint="Requires review" icon={UserX} />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search by customer name, ID, email or mobile number..."
        searchText={(r) => `${r.code} ${r.name} ${r.email} ${r.phone}`}
        extraControls={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Restricted">Suspended / Restricted</option>
            </select>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
            >
              <option value="All">All Dates</option>
              <option value="Dec 2026">Dec 2026</option>
              <option value="Nov 2026">Nov 2026</option>
              <option value="Oct 2026">Oct 2026</option>
            </select>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as typeof sortOrder)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
            >
              <option value="newest">Newest Registration First</option>
              <option value="oldest">Oldest Registration First</option>
            </select>
          </div>
        }
      />

      <DetailDrawer
        open={!!selectedCustomer}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer?.name || ''}
        subtitle={selectedCustomer ? `${selectedCustomer.code} • Registered ${selectedCustomer.registeredAt}` : ''}
      >
        {selectedCustomer && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <div><div className="text-slate-500">Customer ID</div><div className="font-mono font-bold">{selectedCustomer.code}</div></div>
              <div><div className="text-slate-500">Account Status</div><StatusBadge status={selectedCustomer.accountStatus} /></div>
              <div><div className="text-slate-500">Email</div><div className="font-semibold">{selectedCustomer.email}</div></div>
              <div><div className="text-slate-500">Mobile Number</div><div className="font-semibold">{selectedCustomer.phone}</div></div>
              <div><div className="text-slate-500">City & Locality</div><div className="font-semibold">{selectedCustomer.locality}, {selectedCustomer.city} ({selectedCustomer.pincode})</div></div>
              <div><div className="text-slate-500">Total Bookings</div><div className="font-semibold">{selectedCustomer.totalBookings}</div></div>
            </div>
            <div>
              <div className="font-bold mb-2">Recent Bookings ({bookings.filter((b) => b.customerName === selectedCustomer.name).length})</div>
              <div className="space-y-2">
                {bookings.filter((b) => b.customerName === selectedCustomer.name).map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{b.bookingId} • {b.serviceName}</div>
                      <div className="text-[11px] text-slate-500">{b.date} • {b.providerName}</div>
                    </div>
                    <StatusBadge status={b.bookingStatus} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

/* 2. CUSTOMER REVIEWS & RATINGS */
export function CustomerReviewsRatingsPage() {
  const { reviews, moderateReview } = useAdmin();
  const [ratingFilter, setRatingFilter] = useState<'All' | '5' | '4' | '3' | '2' | '1'>('All');
  const [expertFilter, setExpertFilter] = useState('All');
  const [serviceFilter, setServiceFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('All');
  const [reportedOnly, setReportedOnly] = useState(false);

  const [modTarget, setModTarget] = useState<ReviewItem | null>(null);
  const [modReason, setModReason] = useState('');

  const expertsList = useMemo(() => ['All', ...Array.from(new Set(reviews.map((r) => r.providerName)))], [reviews]);
  const servicesList = useMemo(() => ['All', ...Array.from(new Set(reviews.map((r) => r.serviceName)))], [reviews]);
  const datesList = useMemo(() => ['All', ...Array.from(new Set(reviews.map((r) => r.date)))], [reviews]);

  const publishedReviews = reviews.filter((r) => r.status === 'Published');
  const avgRating = publishedReviews.length
    ? (publishedReviews.reduce((acc, r) => acc + r.rating, 0) / publishedReviews.length).toFixed(2)
    : '0.00';
  const flaggedCount = reviews.filter((r) => r.flagged).length;

  const filtered = useMemo(() => {
    return reviews.filter((r) => {
      if (ratingFilter !== 'All' && r.rating !== Number(ratingFilter)) return false;
      if (expertFilter !== 'All' && r.providerName !== expertFilter) return false;
      if (serviceFilter !== 'All' && r.serviceName !== serviceFilter) return false;
      if (dateFilter !== 'All' && r.date !== dateFilter) return false;
      if (reportedOnly && !r.flagged) return false;
      return true;
    });
  }, [reviews, ratingFilter, expertFilter, serviceFilter, dateFilter, reportedOnly]);

  const columns: ColumnDef<ReviewItem>[] = [
    {
      key: 'customer',
      header: 'Customer & Completed Booking',
      render: (r) => (
        <div>
          <div className="font-semibold">{r.customerName}</div>
          <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
            Booking: {r.bookingId || 'RDS-BK-9051'}
          </div>
        </div>
      ),
    },
    {
      key: 'expert',
      header: 'Expert & Service',
      render: (r) => (
        <div>
          <div className="font-semibold">{r.providerName}</div>
          <div className="text-[11px] text-slate-500">{r.serviceName}</div>
        </div>
      ),
    },
    {
      key: 'rating',
      header: 'Rating',
      sortValue: (r) => r.rating,
      render: (r) => (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-700">
          <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> {r.rating}.0
        </span>
      ),
    },
    {
      key: 'comment',
      header: 'Review',
      render: (r) => (
        <div className="max-w-xs">
          <p className="text-slate-700 dark:text-slate-200 line-clamp-2">"{r.comment}"</p>
          {r.flagged && (
            <span className="mt-1 inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
              <Flag className="h-2.5 w-2.5" /> Reported
            </span>
          )}
          {r.moderationReason && (
            <div className="mt-0.5 text-[10px] text-slate-500">Moderation note: {r.moderationReason}</div>
          )}
        </div>
      ),
    },
    { key: 'date', header: 'Date', render: (r) => <span>{r.date}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Moderation',
      align: 'right',
      render: (r) => (
        <button
          onClick={() => { setModTarget(r); setModReason(''); }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-50 cursor-pointer"
        >
          {r.status === 'Published' ? <EyeOff className="h-3.5 w-3.5 text-rose-600" /> : <RotateCcw className="h-3.5 w-3.5 text-emerald-700" />}
          {r.status === 'Published' ? 'Hide' : 'Restore'}
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Reviews & Ratings"
        subtitle="Manage customer feedback linked to completed bookings, moderate reported reviews, and monitor rating distribution"
      />

      {/* Rating Summary & Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="admin-card p-5 flex flex-col justify-between">
          <div className="text-xs font-semibold text-slate-500">Overall Platform Rating</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl font-extrabold text-emerald-900 dark:text-emerald-200">{avgRating}</span>
            <span className="text-xs text-slate-500">/ 5.00 ({publishedReviews.length} published)</span>
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs">
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700">
              {flaggedCount} Reported
            </span>
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-semibold text-slate-600 dark:text-slate-300">
              {reviews.filter((r) => r.status === 'Hidden').length} Hidden
            </span>
          </div>
        </div>

        <div className="admin-card p-5 lg:col-span-2 space-y-2">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">Rating Distribution</div>
          {[5, 4, 3, 2, 1].map((star) => {
            const count = reviews.filter((r) => r.rating === star).length;
            const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-3 text-xs">
                <span className="w-10 font-semibold text-slate-600 dark:text-slate-300">{star} ★</span>
                <div className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-700" style={{ width: `${pct}%` }} />
                </div>
                <span className="w-16 text-right text-slate-500">{count} ({pct}%)</span>
              </div>
            );
          })}
        </div>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search customer, expert, service, or review text..."
        searchText={(r) => `${r.customerName} ${r.providerName} ${r.serviceName} ${r.comment} ${r.bookingId || ''}`}
        extraControls={
          <div className="flex flex-wrap items-center gap-2">
            <select value={ratingFilter} onChange={(e) => setRatingFilter(e.target.value as typeof ratingFilter)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              <option value="All">All Ratings</option>
              {['5', '4', '3', '2', '1'].map((n) => <option key={n} value={n}>{n} Stars</option>)}
            </select>
            <select value={expertFilter} onChange={(e) => setExpertFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              {expertsList.map((e) => <option key={e} value={e}>{e === 'All' ? 'All Experts' : e}</option>)}
            </select>
            <select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              {servicesList.map((s) => <option key={s} value={s}>{s === 'All' ? 'All Services' : s}</option>)}
            </select>
            <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              {datesList.map((d) => <option key={d} value={d}>{d === 'All' ? 'All Dates' : d}</option>)}
            </select>
            <button
              onClick={() => setReportedOnly((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${reportedOnly ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-600'}`}
            >
              Reported Only ({flaggedCount})
            </button>
          </div>
        }
      />

      <Modal
        open={!!modTarget}
        onClose={() => setModTarget(null)}
        title={modTarget?.status === 'Published' ? 'Hide Customer Review' : 'Restore Customer Review'}
        subtitle={modTarget ? `${modTarget.customerName} on ${modTarget.providerName} (${modTarget.rating}★)` : ''}
      >
        {modTarget && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 italic">"{modTarget.comment}"</div>
            <textarea
              rows={3}
              value={modReason}
              onChange={(e) => setModReason(e.target.value)}
              placeholder="Enter mandatory moderation reason (logged to Activity Logs & synced to shared backend)..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setModTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold cursor-pointer">Cancel</button>
              <button
                disabled={!modReason.trim()}
                onClick={() => {
                  moderateReview(modTarget.id, modTarget.status === 'Published' ? 'Hidden' : 'Published', modReason.trim());
                  setModTarget(null);
                }}
                className="rounded-xl bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                Confirm {modTarget.status === 'Published' ? 'Hide' : 'Restore'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* 3. CUSTOMER NOTIFICATIONS */
export function CustomerNotificationsPage() {
  const { customerNotifications, sendCustomerNotification, toggleCustomerNotificationRead } = useAdmin();
  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetSegment, setTargetSegment] = useState<CustomerNotificationItem['targetSegment']>('All Customers');
  const [type, setType] = useState<CustomerNotificationItem['type']>('Announcement');
  const [destination, setDestination] = useState('Home');
  const [deliveryStatus, setDeliveryStatus] = useState<CustomerNotificationItem['deliveryStatus']>('Delivered');

  // Filters
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('All');

  const datesList = useMemo(() => ['All', ...Array.from(new Set(customerNotifications.map((n) => n.date)))], [customerNotifications]);

  const filtered = useMemo(() => {
    return customerNotifications.filter((n) => {
      if (typeFilter !== 'All' && n.type !== typeFilter) return false;
      if (statusFilter !== 'All' && n.deliveryStatus !== statusFilter) return false;
      if (dateFilter !== 'All' && n.date !== dateFilter) return false;
      return true;
    });
  }, [customerNotifications, typeFilter, statusFilter, dateFilter]);

  const columns: ColumnDef<CustomerNotificationItem>[] = [
    {
      key: 'title',
      header: 'Notification',
      render: (r) => (
        <div>
          <div className="flex items-center gap-1.5 font-semibold">
            {!r.read && <span className="h-2 w-2 rounded-full bg-emerald-600" />}
            <span>{r.title}</span>
          </div>
          <div className="text-[11px] text-slate-500 line-clamp-1">{r.message}</div>
        </div>
      ),
    },
    { key: 'segment', header: 'Target Group', render: (r) => <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">{r.targetSegment}</span> },
    { key: 'type', header: 'Type', render: (r) => <span>{r.type}</span> },
    { key: 'dest', header: 'Destination', render: (r) => <span className="font-mono text-[11px]">/{r.destination.toLowerCase()}</span> },
    { key: 'date', header: 'Date', render: (r) => <span>{r.date}</span> },
    { key: 'status', header: 'Delivery', render: (r) => <StatusBadge status={r.deliveryStatus} /> },
    {
      key: 'read',
      header: 'Read State',
      align: 'right',
      render: (r) => (
        <button
          onClick={() => toggleCustomerNotificationRead(r.id)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-50 cursor-pointer"
        >
          <CheckCheck className="h-3.5 w-3.5 text-emerald-700" />
          {r.read ? 'Read' : 'Unread'}
        </button>
      ),
    },
  ];

  const handleSend = () => {
    if (!title.trim() || !message.trim()) return;
    sendCustomerNotification({
      title: title.trim(),
      message: message.trim(),
      targetSegment,
      type,
      destination,
      deliveryStatus,
    });
    setTitle('');
    setMessage('');
    setComposeOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Notifications"
        subtitle="Create targeted announcements for all, new, active, or inactive customers with deduplication and delivery tracking"
        actions={
          <button
            onClick={() => setComposeOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" /> New Customer Notification
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <KpiCard label="Total Sent / Logged" value={String(customerNotifications.length)} hint="Deduplicated history" icon={Bell} />
        <KpiCard label="Delivered" value={String(customerNotifications.filter((n) => n.deliveryStatus === 'Delivered').length)} hint="Synced to Customer App" icon={CheckCheck} />
        <KpiCard label="Unread" value={String(customerNotifications.filter((n) => !n.read).length)} hint="Pending customer view" icon={Bell} />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search notification title, message, or target group..."
        searchText={(r) => `${r.title} ${r.message} ${r.targetSegment} ${r.type}`}
        extraControls={
          <div className="flex flex-wrap items-center gap-2">
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              <option value="All">All Types</option>
              <option value="Announcement">Announcement</option>
              <option value="Booking">Booking</option>
              <option value="Promotion">Promotion</option>
              <option value="System">System</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              <option value="All">All Delivery States</option>
              <option value="Delivered">Delivered</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Failed">Failed</option>
            </select>
            <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              {datesList.map((d) => <option key={d} value={d}>{d === 'All' ? 'All Dates' : d}</option>)}
            </select>
          </div>
        }
      />

      <Modal open={composeOpen} onClose={() => setComposeOpen(false)} title="Send Customer Notification" subtitle="Uses shared notification service with duplicate prevention & consent respect">
        <div className="space-y-3 text-xs">
          <div>
            <label className="font-bold">Notification Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Weekend Advisory Offers in Chennai" className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          </div>
          <div>
            <label className="font-bold">Message *</label>
            <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Enter clear notification message..." className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold">Target Customer Group</label>
              <select value={targetSegment} onChange={(e) => setTargetSegment(e.target.value as CustomerNotificationItem['targetSegment'])} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                <option value="All Customers">All Customers</option>
                <option value="New Customers">New Customers</option>
                <option value="Active Customers">Active Customers</option>
                <option value="Inactive Customers">Inactive Customers</option>
              </select>
            </div>
            <div>
              <label className="font-bold">Notification Type</label>
              <select value={type} onChange={(e) => setType(e.target.value as CustomerNotificationItem['type'])} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                <option value="Announcement">Announcement</option>
                <option value="Promotion">Promotion</option>
                <option value="Booking">Booking</option>
                <option value="System">System</option>
              </select>
            </div>
            <div>
              <label className="font-bold">App Destination / Action</label>
              <select value={destination} onChange={(e) => setDestination(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                <option value="Home">Home Screen</option>
                <option value="Explore">Explore Services</option>
                <option value="Bookings">My Bookings</option>
                <option value="Saved">Saved Experts</option>
                <option value="Profile">Profile & Offers</option>
              </select>
            </div>
            <div>
              <label className="font-bold">Dispatch Mode</label>
              <select value={deliveryStatus} onChange={(e) => setDeliveryStatus(e.target.value as CustomerNotificationItem['deliveryStatus'])} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                <option value="Delivered">Send Immediately</option>
                <option value="Scheduled">Schedule for Later</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setComposeOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold cursor-pointer">Cancel</button>
            <button disabled={!title.trim() || !message.trim()} onClick={handleSend} className="rounded-xl bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
              Send Notification
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* 4. BOOKING MANAGEMENT — CUSTOMER VIEW (REUSES SAME BOOKINGS RECORDS) */
export function CustomerBookingViewPage() {
  const { bookings, navigate } = useAdmin();
  const [statusFilter, setStatusFilter] = useState('All');
  const [expertFilter, setExpertFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('All');
  const [selected, setSelected] = useState<Booking | null>(null);

  const expertsList = useMemo(() => ['All', ...Array.from(new Set(bookings.map((b) => b.providerName)))], [bookings]);
  const datesList = useMemo(() => ['All', ...Array.from(new Set(bookings.map((b) => b.date)))], [bookings]);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter === 'Pending' && !['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus)) return false;
      if (statusFilter === 'Cancelled' && !['Cancelled', 'Rescheduled', 'Rejected'].includes(b.bookingStatus)) return false;
      if (!['All', 'Pending', 'Cancelled'].includes(statusFilter) && b.bookingStatus !== statusFilter) return false;
      if (expertFilter !== 'All' && b.providerName !== expertFilter) return false;
      if (paymentFilter !== 'All' && b.paymentStatus !== paymentFilter) return false;
      if (dateFilter !== 'All' && b.date !== dateFilter) return false;
      return true;
    });
  }, [bookings, statusFilter, expertFilter, paymentFilter, dateFilter]);

  const customerHistory = useMemo(
    () => (selected ? bookings.filter((b) => b.customerName === selected.customerName) : []),
    [selected, bookings]
  );

  const columns: ColumnDef<Booking>[] = [
    {
      key: 'customer',
      header: 'Customer & Booking ID',
      sortValue: (r) => r.customerName,
      render: (r) => (
        <div>
          <div className="font-semibold">{r.customerName}</div>
          <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">{r.bookingId} • {r.locality}</div>
        </div>
      ),
    },
    {
      key: 'service',
      header: 'Service & Expert',
      render: (r) => (
        <div>
          <div className="font-semibold">{r.serviceName}</div>
          <div className="text-[11px] text-slate-500">{r.providerName} • {r.deliveryMode}</div>
        </div>
      ),
    },
    { key: 'schedule', header: 'Schedule', render: (r) => <span>{r.date} • {r.time}</span> },
    { key: 'bookingStatus', header: 'Booking Status', render: (r) => <StatusBadge status={r.bookingStatus} /> },
    { key: 'paymentStatus', header: 'Payment Status', render: (r) => <StatusBadge status={r.paymentStatus} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => setSelected(r)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-50 cursor-pointer"
          >
            History
          </button>
          <button
            onClick={() => navigate('bookings-all')}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
          >
            Manage <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Booking Management — Customer View"
        subtitle="Customer-focused view over the shared booking records with customer history, cancellation/rescheduling tracking, and direct links to main Booking Management"
      />

      {/* Quick Status Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { label: 'All', count: bookings.length },
          { label: 'Pending', count: bookings.filter((b) => ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus)).length },
          { label: 'Confirmed', count: bookings.filter((b) => b.bookingStatus === 'Confirmed').length },
          { label: 'Completed', count: bookings.filter((b) => b.bookingStatus === 'Completed').length },
          { label: 'Cancelled', count: bookings.filter((b) => ['Cancelled', 'Rescheduled', 'Rejected'].includes(b.bookingStatus)).length },
          { label: 'Disputed', count: bookings.filter((b) => b.bookingStatus === 'Disputed').length },
        ].map((pill) => (
          <button
            key={pill.label}
            onClick={() => setStatusFilter(pill.label)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              statusFilter === pill.label
                ? 'bg-emerald-800 text-white'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            {pill.label} ({pill.count})
          </button>
        ))}
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search by customer name, booking ID, or service..."
        searchText={(r) => `${r.customerName} ${r.bookingId} ${r.serviceName} ${r.providerName}`}
        extraControls={
          <div className="flex flex-wrap items-center gap-2">
            <select value={expertFilter} onChange={(e) => setExpertFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              {expertsList.map((e) => <option key={e} value={e}>{e === 'All' ? 'All Experts' : e}</option>)}
            </select>
            <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              <option value="All">All Payment Status</option>
              <option value="Collected">Collected</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Pending">Pending</option>
              <option value="Refunded">Refunded</option>
            </select>
            <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              {datesList.map((d) => <option key={d} value={d}>{d === 'All' ? 'All Dates' : d}</option>)}
            </select>
          </div>
        }
      />

      <DetailDrawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.customerName} — ${selected.bookingId}` : ''}
        subtitle={selected ? `${selected.serviceName} • ${selected.providerName}` : ''}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <div><div className="text-slate-500">Booking Status</div><StatusBadge status={selected.bookingStatus} /></div>
              <div><div className="text-slate-500">Payment Status</div><StatusBadge status={selected.paymentStatus} /></div>
              <div><div className="text-slate-500">Booking Model</div><div className="font-semibold">{selected.bookingModel}</div></div>
              <div><div className="text-slate-500">Delivery Mode</div><div className="font-semibold">{selected.deliveryMode}</div></div>
              <div><div className="text-slate-500">Schedule</div><div className="font-semibold">{selected.date} • {selected.time}</div></div>
              <div><div className="text-slate-500">Amount</div><div className="font-semibold">₹{selected.finalPrice.toLocaleString('en-IN')}</div></div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/30 p-3">
              <div className="font-bold text-emerald-900 dark:text-emerald-200">Cancellation & Rescheduling Tracker</div>
              <div className="mt-1 text-slate-600 dark:text-slate-300">
                Total Bookings by {selected.customerName}: <strong>{customerHistory.length}</strong> •
                Cancelled/Rescheduled: <strong>{customerHistory.filter((h) => ['Cancelled', 'Rescheduled'].includes(h.bookingStatus)).length}</strong>
              </div>
            </div>

            <div>
              <div className="font-bold mb-2">Customer Booking History</div>
              <div className="space-y-2">
                {customerHistory.map((h) => (
                  <div key={h.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{h.bookingId} • {h.serviceName}</div>
                      <div className="text-[11px] text-slate-500">{h.date} • {h.time} • {h.providerName}</div>
                    </div>
                    <StatusBadge status={h.bookingStatus} />
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={() => { setSelected(null); navigate('bookings-all'); }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-800 py-2.5 font-semibold text-white cursor-pointer"
            >
              Open in Main Booking Management <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
