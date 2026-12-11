import {
  Users,
  Briefcase,
  BadgeCheck,
  Layers,
  CalendarDays,
  Clock,
  CreditCard,
  TrendingUp,
  Wallet,
  AlertTriangle,
  Download,
  MapPin,
  Star,
  Award,
  Activity,
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { KpiCard, PageHeader, StatusBadge, MiniBarChart } from '../components/ui/AdminUI';

/* 01A. BUSINESS OVERVIEW */
export function BusinessOverviewPage() {
  const { customers, providers, services, bookings, transactions, navigate, dateFilter } = useAdmin();

  const verifiedProviders = providers.filter((p) => p.verificationStatus === 'Approved' && p.accountStatus === 'Active').length;
  const activeServices = services.filter((s) => s.published).length;
  const todaysBookings = bookings.filter((b) => b.isToday).length;
  const pendingBookings = bookings.filter((b) => ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus)).length;

  // Strictly separate Gross Booking Value, Actual Collected Payments, and Platform Commission Revenue
  const grossBookingValue = bookings.reduce((sum, b) => sum + b.finalPrice, 0);
  const actualCollected = transactions
    .filter((t) => t.status === 'Collected')
    .reduce((sum, t) => sum + t.collectedAmount, 0);
  const platformCommission = transactions
    .filter((t) => t.status === 'Collected')
    .reduce((sum, t) => sum + t.commissionAmount, 0);

  const localityDemand = [
    { label: 'Adyar', value: 18 },
    { label: 'Anna Nagar', value: 15 },
    { label: 'T. Nagar', value: 12 },
    { label: 'Velachery', value: 10 },
    { label: 'OMR', value: 14 },
    { label: 'Mylapore', value: 9 },
  ];
  const maxLocality = Math.max(...localityDemand.map((d) => d.value), 1);
  const totalLocality = localityDemand.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Business Overview"
        subtitle={`Chennai Launch Marketplace KPIs • Filter: ${dateFilter.toUpperCase()} (Gross, Collections & Commission tracked separately)`}
        actions={
          <button
            onClick={() => navigate('todays-operations')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5 text-[#00C99A]" />
            Open Today's Operations →
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="Total Customers"
          value={customers.length}
          icon={Users}
          iconClassName="bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800"
          onClick={() => navigate('customers')}
        />
        <KpiCard
          label="Registered Experts"
          value={providers.length}
          hint={`${verifiedProviders} verified & active`}
          icon={Briefcase}
          iconClassName="bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800"
          onClick={() => navigate('providers')}
        />
        <KpiCard
          label="Verified / Active Experts"
          value={verifiedProviders}
          icon={BadgeCheck}
          iconClassName="bg-[#DDF8EC] text-[#0A8F6F] border-[#BFEFDB] dark:bg-emerald-950 dark:text-[#00C99A] dark:border-emerald-800"
          onClick={() => navigate('provider-verification')}
        />
        <KpiCard
          label="Active Published Services"
          value={activeServices}
          hint={`${services.length} total`}
          icon={Layers}
          iconClassName="bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800"
          onClick={() => navigate('service-listings')}
        />
        <KpiCard
          label="Total / Today's Bookings"
          value={`${bookings.length} / ${todaysBookings}`}
          icon={CalendarDays}
          iconClassName="bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800"
          onClick={() => navigate('bookings-all')}
        />
        <KpiCard
          label="Pending Bookings"
          value={pendingBookings}
          icon={Clock}
          iconClassName="bg-orange-50 text-orange-600 border-orange-200/80 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800"
          onClick={() => navigate('bookings-pending')}
        />
        <KpiCard
          label="Gross Booking Value"
          value={`₹${grossBookingValue.toLocaleString('en-IN')}`}
          hint="Includes unpaid quotes"
          icon={Wallet}
          iconClassName="bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800"
          onClick={() => navigate('bookings-all')}
        />
        <KpiCard
          label="Actual Collected Payments"
          value={`₹${actualCollected.toLocaleString('en-IN')}`}
          hint="Verified gateway receipts"
          icon={CreditCard}
          iconClassName="bg-[#DDF8EC] text-[#0A8F6F] border-[#BFEFDB] dark:bg-emerald-950 dark:text-[#00C99A] dark:border-emerald-800"
          onClick={() => navigate('transactions')}
        />
        <KpiCard
          label="Platform Commission Revenue"
          value={`₹${platformCommission.toLocaleString('en-IN')}`}
          hint="Net platform earnings"
          icon={TrendingUp}
          iconClassName="bg-[#00C99A]/20 text-[#173D35] border-[#00C99A]/45 dark:bg-emerald-900/60 dark:text-[#00C99A] dark:border-emerald-700"
          onClick={() => navigate('platform-commission')}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Enhanced Chennai Locality Demand Graph */}
        <div className="admin-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DDF8EC] text-[#0A8F6F] border border-[#BFEFDB]">
                <MapPin className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-[#14231F] dark:text-white">
                  📍 Chennai Locality Demand (Bookings)
                </h2>
                <p className="text-xs text-slate-500">Active Chennai pilot zones • Hover bars for demand share</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BFEFDB] bg-[#ECFBF4] px-3 py-1 text-[11px] font-bold text-[#173D35]">
              {totalLocality} Bookings • {localityDemand.length} Zones
            </span>
          </div>

          <div className="grid grid-cols-6 gap-3 items-end h-52 pt-4 px-2 rounded-2xl bg-[#F5FAF7] dark:bg-slate-900/50 border border-[#E6EFEB] dark:border-slate-800">
            {localityDemand.map((d) => {
              const heightPct = Math.max(14, Math.round((d.value / maxLocality) * 100));
              const sharePct = Math.round((d.value / totalLocality) * 100);
              const isTop = d.value === maxLocality;
              return (
                <div key={d.label} className="group flex flex-col items-center h-full justify-end pb-2">
                  <div className="relative flex flex-col items-center w-full h-36 justify-end">
                    <div className="mb-1.5 rounded-lg bg-[#173D35] px-2 py-0.5 text-[10px] font-bold text-white opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all shadow-xs">
                      {d.value} <span className="text-[#00C99A]">({sharePct}%)</span>
                    </div>
                    <div
                      style={{ height: `${heightPct}%` }}
                      title={`${d.label}: ${d.value} bookings (${sharePct}% of Chennai demand)`}
                      className={`rpm-bar-grow w-full max-w-11 rounded-t-xl transition-all duration-300 ${
                        isTop
                          ? 'bg-gradient-to-t from-[#173D35] via-[#0A8F6F] to-[#00C99A] shadow-sm'
                          : 'bg-gradient-to-t from-[#0A8F6F]/85 to-[#00C99A]/75 group-hover:from-[#173D35] group-hover:to-[#00C99A]'
                      }`}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-full">
                    {isTop && <MapPin className="h-3 w-3 shrink-0 text-[#00C99A]" />}
                    <span className="truncate">{d.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Enhanced Top-Performing Providers */}
        <div className="admin-card p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80">
                <Award className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-[#14231F] dark:text-white">Top-Performing Providers</h2>
                <p className="text-[11px] text-slate-500">Highest rated verified experts</p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {providers
              .filter((p) => p.verificationStatus === 'Approved')
              .map((p) => {
                const initials = p.name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase();
                const hasRealPhoto = Boolean(p.profilePhotoUrl && !p.profilePhotoUrl.startsWith('data:image/svg'));
                return (
                  <div
                    key={p.id}
                    onClick={() => navigate('providers')}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E6EFEB] dark:border-slate-800 bg-[#F5FAF7]/60 dark:bg-slate-900/40 p-2.5 hover:border-[#00C99A] hover:bg-[#ECFBF4]/70 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {hasRealPhoto ? (
                        <img
                          src={p.profilePhotoUrl}
                          alt={p.name}
                          className="h-10 w-10 shrink-0 rounded-xl border border-[#00C99A]/50 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#173D35] font-display text-xs font-extrabold text-[#00C99A]">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 font-semibold text-[#14231F] dark:text-white truncate">
                          <span className="truncate">{p.name}</span>
                          <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#00C99A]" />
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                          <span className="truncate">{p.category}</span>
                          <span>•</span>
                          <MapPin className="h-3 w-3 shrink-0 text-[#0A8F6F]" />
                          <span className="truncate">{p.serviceableLocalities[0] || p.city}</span>
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 font-bold text-amber-700">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                      {p.rating}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* 01B. TODAY'S OPERATIONS */
export function TodaysOperationsPage() {
  const { bookings, providers, services, refunds, tickets, navigate } = useAdmin();

  const todayApts = bookings.filter((b) => b.isToday);
  const pendingConf = bookings.filter((b) => ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus));
  const pendingVerif = providers.filter((p) => p.verificationStatus === 'Pending' || p.verificationStatus === 'Correction Required');
  const pendingServices = services.filter((s) => s.approvalStatus === 'Pending');
  const pendingRefunds = refunds.filter((r) => r.status === 'Pending Approval');
  const openComplaints = tickets.filter((t) => t.kind === 'Customer Complaint' && t.status !== 'Resolved');

  return (
    <div className="space-y-5">
      <PageHeader title="Today's Operations" subtitle="Actionable operational queue for Chennai daily operations (09 Dec 2026)" />

      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard label="Today's Bookings" value={todayApts.length} onClick={() => navigate('bookings-today')} />
        <KpiCard label="Pending Provider Confirmation" value={pendingConf.length} onClick={() => navigate('bookings-pending')} />
        <KpiCard label="Pending Verifications / Services" value={`${pendingVerif.length} / ${pendingServices.length}`} onClick={() => navigate('provider-verification')} />
        <KpiCard label="Refunds & Open Complaints" value={`${pendingRefunds.length} / ${openComplaints.length}`} onClick={() => navigate('refunds')} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="admin-card p-5 space-y-2.5 text-xs">
          <div className="flex justify-between font-display text-sm font-bold">
            <span>Today's & Upcoming Schedule</span>
            <button onClick={() => navigate('bookings-all')} className="text-xs text-emerald-700 cursor-pointer">All Bookings →</button>
          </div>
          {todayApts.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-3">
              <div>
                <div className="font-bold">{b.bookingId} • {b.serviceName}</div>
                <div className="text-slate-500">{b.customerName} ↔ {b.providerName} • {b.time} ({b.deliveryMode})</div>
              </div>
              <StatusBadge status={b.bookingStatus} />
            </div>
          ))}
        </div>

        <div className="admin-card p-5 space-y-2.5 text-xs">
          <div className="font-display text-sm font-bold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Action Required Now
          </div>
          {pendingVerif.map((p) => (
            <button key={p.id} onClick={() => navigate('provider-verification')} className="flex w-full items-center justify-between rounded-xl bg-amber-50 dark:bg-amber-950/30 p-3 text-left cursor-pointer">
              <div>
                <div className="font-bold text-amber-950 dark:text-amber-200">Verify Provider: {p.name}</div>
                <div className="text-amber-800 dark:text-amber-300">{p.category} • {p.verificationStatus}</div>
              </div>
              <span className="font-semibold text-amber-900">Review →</span>
            </button>
          ))}
          {pendingRefunds.map((r) => (
            <button key={r.id} onClick={() => navigate('refunds')} className="flex w-full items-center justify-between rounded-xl bg-rose-50 dark:bg-rose-950/30 p-3 text-left cursor-pointer">
              <div>
                <div className="font-bold text-rose-900 dark:text-rose-200">Refund Request: {r.refundId} (₹{r.amount})</div>
                <div className="text-rose-700 dark:text-rose-300">{r.customerName} • {r.reason}</div>
              </div>
              <span className="font-semibold text-rose-800">Approve →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* 01C. ANALYTICS & REPORTS */
export function AnalyticsReportsPage() {
  const { bookings, transactions, exportCsv } = useAdmin();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics & Reports"
        subtitle="Booking & revenue trends, customer/provider growth, popular categories, and locality breakdowns"
        actions={
          <button
            onClick={() =>
              exportCsv(
                'rpm-dscheduling-chennai-analytics.csv',
                ['BookingID', 'Category', 'Locality', 'BookingModel', 'DeliveryMode', 'Price INR', 'Status'],
                bookings.map((b) => [b.bookingId, b.category, b.locality, b.bookingModel, b.deliveryMode, b.finalPrice, b.bookingStatus])
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Report CSV
          </button>
        }
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="admin-card p-5">
          <h2 className="font-display text-sm font-bold mb-2">Collected Payments Trend (INR)</h2>
          <MiniBarChart
            unitPrefix="₹"
            data={[
              { label: 'Wk 1', value: 18500 },
              { label: 'Wk 2', value: 24200 },
              { label: 'Wk 3', value: 29800 },
              { label: 'Wk 4', value: 36400 },
            ]}
          />
        </div>
        <div className="admin-card p-5">
          <h2 className="font-display text-sm font-bold mb-2">Popular Categories (Bookings)</h2>
          <MiniBarChart
            data={[
              { label: 'Legal', value: 22 },
              { label: 'Business', value: 28 },
              { label: 'Career', value: 19 },
              { label: 'Tech', value: 16 },
              { label: 'Education', value: 14 },
              { label: 'Personal', value: 9 },
            ]}
          />
        </div>
      </div>
      <div className="admin-card p-5 text-xs">
        <div className="font-display text-sm font-bold mb-2">Financial Separation Summary ({transactions.length} transactions)</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
            <div className="text-slate-500">Gross Booking Value</div>
            <div className="font-display text-lg font-bold mt-0.5">₹{bookings.reduce((s, b) => s + b.finalPrice, 0).toLocaleString('en-IN')}</div>
          </div>
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 p-3">
            <div className="text-emerald-800 dark:text-emerald-300">Actual Collected Payments</div>
            <div className="font-display text-lg font-bold text-emerald-900 dark:text-emerald-200 mt-0.5">₹{transactions.filter((t) => t.status === 'Collected').reduce((s, t) => s + t.collectedAmount, 0).toLocaleString('en-IN')}</div>
          </div>
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-3">
            <div className="text-amber-800 dark:text-amber-300">Platform Commission Revenue</div>
            <div className="font-display text-lg font-bold text-amber-900 dark:text-amber-200 mt-0.5">₹{transactions.filter((t) => t.status === 'Collected').reduce((s, t) => s + t.commissionAmount, 0).toLocaleString('en-IN')}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
