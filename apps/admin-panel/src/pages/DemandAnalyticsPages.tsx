import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  TrendingUp,
  MapPin,
  AlertCircle,
  Users,
  Download,
  RefreshCw,
  Compass,
  Sparkles,
  BarChart3,
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { apiRequest } from '../services/apiClient';
import {
  PageHeader,
  KpiCard,
  StatusBadge,
  DataTable,
  type ColumnDef,
} from '../components/ui/AdminUI';

export type DemandView =
  | 'overview'
  | 'expertise'
  | 'services'
  | 'unfulfilled'
  | 'localities'
  | 'availability'
  | 'gaps'
  | 'search-trends'
  | 'category-perf'
  | 'city-expansion';

interface CountRow {
  label: string;
  count: number;
}

interface SearchEventRow {
  id: string;
  query: string;
  categoryName: string;
  expertiseName: string;
  city: string;
  locality: string;
  resultsCount: number;
  convertedToBooking: boolean;
  createdAt: string;
}

interface LocalitySupplyRow {
  city: string;
  locality: string;
  pincode: string;
  active: boolean;
  expertsAvailable: number;
  searches: number;
  bookings: number;
  gapScore: number;
}

interface DemandPayload {
  totalSearches: number;
  convertedSearches: number;
  conversionRate: number;
  unfulfilledCount: number;
  unfulfilledRequests: SearchEventRow[];
  searchesByCategory: CountRow[];
  searchesByExpertise: CountRow[];
  bookingsByService: CountRow[];
  demandByLocality: CountRow[];
  demandByCity: CountRow[];
  localitySupply: LocalitySupplyRow[];
  recentEvents: SearchEventRow[];
}

const VIEW_META: Record<DemandView, { title: string; subtitle: string }> = {
  overview: { title: 'Demand Overview', subtitle: 'Live search events, service bookings, conversion rates & supply coverage from shared backend' },
  expertise: { title: 'Most Searched Expertise', subtitle: 'Ranking of areas of expertise customers actively search for' },
  services: { title: 'Most Booked Services', subtitle: 'Top-performing service offerings by actual booking volume' },
  unfulfilled: { title: 'Unfulfilled Service Requests', subtitle: 'Zero-result customer searches indicating new expertise or experts needed' },
  localities: { title: 'Locality-wise Demand', subtitle: 'Search & booking concentration across Chennai localities' },
  availability: { title: 'Expert Availability by Location', subtitle: 'Active verified expert supply mapped against serviceable areas' },
  gaps: { title: 'Service Coverage Gaps', subtitle: 'High-demand localities & categories with low active expert supply' },
  'search-trends': { title: 'Customer Search Trends', subtitle: 'Deduplicated customer search stream & conversion tracking' },
  'category-perf': { title: 'Category Performance', subtitle: 'Demand share across marketplace service categories' },
  'city-expansion': { title: 'City Expansion Insights', subtitle: 'Out-of-Chennai search signals identifying next launch cities' },
};

function HorizontalBarCard({
  title,
  subtitle,
  rows,
  emptyText = 'No recorded events yet.',
}: {
  title: string;
  subtitle: string;
  rows: CountRow[];
  emptyText?: string;
}) {
  const maxVal = Math.max(...rows.map((r) => r.count), 1);
  return (
    <div className="admin-card p-5 space-y-3">
      <div>
        <h3 className="font-display text-sm font-bold text-[#14231F] dark:text-white">{title}</h3>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-500 py-4">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {rows.slice(0, 8).map((r) => {
            const pct = Math.max(8, Math.round((r.count / maxVal) * 100));
            return (
              <div key={r.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate pr-2">{r.label}</span>
                  <span className="font-mono font-bold text-[#173D35] dark:text-[#00C99A]">{r.count}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#ECFBF4] dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#173D35] to-[#00C99A] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DemandAnalyticsPage({ view }: { view: DemandView }) {
  const { exportCsv, dateFilter } = useAdmin();
  const [data, setData] = useState<DemandPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cityFilter, setCityFilter] = useState('All');
  const [localityFilter, setLocalityFilter] = useState('All');

  const fetchAnalytics = useCallback(async () => {
    try {
      setError('');
      const payload = await apiRequest<DemandPayload>('/api/v1/analytics/demand');
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch /api/v1/analytics/demand.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const citiesList = useMemo(
    () => ['All', ...Array.from(new Set((data?.recentEvents || []).map((e) => e.city)))],
    [data]
  );
  const localitiesList = useMemo(
    () => ['All', ...Array.from(new Set((data?.recentEvents || []).map((e) => e.locality)))],
    [data]
  );

  const filteredEvents = useMemo(() => {
    return (data?.recentEvents || []).filter((e) => {
      if (cityFilter !== 'All' && e.city !== cityFilter) return false;
      if (localityFilter !== 'All' && e.locality !== localityFilter) return false;
      return true;
    });
  }, [data, cityFilter, localityFilter]);

  const filteredSupply = useMemo(() => {
    return (data?.localitySupply || []).filter((l) => {
      if (cityFilter !== 'All' && l.city !== cityFilter) return false;
      if (localityFilter !== 'All' && l.locality !== localityFilter) return false;
      return true;
    });
  }, [data, cityFilter, localityFilter]);

  const supplyColumns: ColumnDef<LocalitySupplyRow>[] = [
    { key: 'loc', header: 'Locality & PIN', render: (r) => <div><div className="font-semibold">{r.locality}, {r.city}</div><div className="text-[11px] font-mono text-slate-500">PIN {r.pincode}</div></div> },
    { key: 'searches', header: 'Searches', sortValue: (r) => r.searches, render: (r) => <span className="font-bold">{r.searches}</span> },
    { key: 'bookings', header: 'Bookings', sortValue: (r) => r.bookings, render: (r) => <span className="font-bold text-[#0A8F6F]">{r.bookings}</span> },
    { key: 'supply', header: 'Active Experts', sortValue: (r) => r.expertsAvailable, render: (r) => <span className="font-bold">{r.expertsAvailable}</span> },
    {
      key: 'gap',
      header: 'Coverage Status',
      sortValue: (r) => r.gapScore,
      render: (r) => (
        <StatusBadge
          status={r.expertsAvailable === 0 ? 'No Supply' : r.gapScore > 0 ? 'Supply Gap' : 'Healthy'}
          tone={r.expertsAvailable === 0 ? 'red' : r.gapScore > 0 ? 'amber' : 'green'}
        />
      ),
    },
  ];

  const eventColumns: ColumnDef<SearchEventRow>[] = [
    { key: 'query', header: 'Search Query', render: (r) => <span className="font-semibold">"{r.query}"</span> },
    { key: 'cat', header: 'Category / Expertise', render: (r) => <div><div>{r.categoryName}</div><div className="text-[11px] text-slate-500">{r.expertiseName}</div></div> },
    { key: 'loc', header: 'City / Locality', render: (r) => <span>{r.locality}, {r.city}</span> },
    { key: 'res', header: 'Matches Found', sortValue: (r) => r.resultsCount, render: (r) => <StatusBadge status={r.resultsCount === 0 ? 'Unfulfilled (0)' : `${r.resultsCount} Matches`} tone={r.resultsCount === 0 ? 'red' : 'green'} /> },
    { key: 'conv', header: 'Converted', render: (r) => <StatusBadge status={r.convertedToBooking ? 'Booked' : 'Not Booked'} tone={r.convertedToBooking ? 'green' : 'slate'} /> },
    { key: 'date', header: 'Date', render: (r) => <span>{r.createdAt}</span> },
  ];

  const handleExport = () => {
    exportCsv(
      `demand-analytics-${view}.csv`,
      ['Query', 'Category', 'Expertise', 'City', 'Locality', 'Matches', 'Converted', 'Date'],
      filteredEvents.map((e) => [e.query, e.categoryName, e.expertiseName, e.city, e.locality, e.resultsCount, e.convertedToBooking ? 'Yes' : 'No', e.createdAt])
    );
  };

  const meta = VIEW_META[view];
  const topCategory = data?.searchesByCategory?.[0]?.label || '—';
  const topExpertise = data?.searchesByExpertise?.[0]?.label || '—';
  const topService = data?.bookingsByService?.[0]?.label || '—';
  const highDemandLoc = data?.demandByLocality?.[0]?.label || '—';
  const lowSupplyLoc = [...(data?.localitySupply || [])].sort((a, b) => a.expertsAvailable - b.expertsAvailable)[0]?.locality || '—';
  const totalActiveExperts = (data?.localitySupply || []).reduce((acc, l) => acc + l.expertsAvailable, 0);
  const gapsCount = (data?.localitySupply || []).filter((l) => l.gapScore > 0 || l.expertsAvailable === 0).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`📊 ${meta.title}`}
        subtitle={`${meta.subtitle} • Date Scope: ${dateFilter.toUpperCase()} (Live backend events only)`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="rounded-xl border border-[#BFEFDB] bg-white px-3 py-2 text-xs font-semibold">
              {citiesList.map((c) => <option key={c} value={c}>{c === 'All' ? 'All Cities' : c}</option>)}
            </select>
            <select value={localityFilter} onChange={(e) => setLocalityFilter(e.target.value)} className="rounded-xl border border-[#BFEFDB] bg-white px-3 py-2 text-xs font-semibold">
              {localitiesList.map((l) => <option key={l} value={l}>{l === 'All' ? 'All Localities' : l}</option>)}
            </select>
            <button onClick={fetchAnalytics} className="inline-flex items-center gap-1 rounded-xl border border-[#BFEFDB] bg-white px-3 py-2 text-xs font-semibold text-[#173D35] cursor-pointer">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button onClick={handleExport} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
              <Download className="h-3.5 w-3.5 text-[#00C99A]" /> Export Report
            </button>
          </div>
        }
      />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5 animate-pulse">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="admin-card h-24 p-4" />)}
        </div>
      ) : (
        <>
          {/* Dashboard Metrics Grid */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard label="Total Service Searches" value={data.totalSearches} hint="Deduplicated events" icon={Search} iconClassName="bg-sky-50 text-sky-700 border-sky-200" />
            <KpiCard label="Search-to-Booking" value={`${data.conversionRate}%`} hint={`${data.convertedSearches} converted`} icon={TrendingUp} iconClassName="bg-[#DDF8EC] text-[#0A8F6F] border-[#BFEFDB]" />
            <KpiCard label="Unfulfilled Searches" value={data.unfulfilledCount} hint="0 matching experts" icon={AlertCircle} iconClassName="bg-rose-50 text-rose-700 border-rose-200" />
            <KpiCard label="High-Demand Locality" value={highDemandLoc} hint={`Low supply: ${lowSupplyLoc}`} icon={MapPin} iconClassName="bg-violet-50 text-violet-700 border-violet-200" />
            <KpiCard label="Coverage Gaps" value={gapsCount} hint={`${totalActiveExperts} locality expert slots`} icon={Users} iconClassName="bg-orange-50 text-orange-600 border-orange-200" />
          </div>

          {/* Business Insights Banner */}
          <div className="admin-card p-5 border-[#BFEFDB] bg-gradient-to-r from-[#ECFBF4] to-white dark:from-emerald-950/40 dark:to-[#132520]">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-[#173D35] dark:text-white mb-2">
              <Sparkles className="h-4 w-4 text-[#00C99A]" />
              Actionable Business & Expansion Insights
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 text-xs">
              <div className="rounded-xl bg-white/90 dark:bg-slate-900/60 border border-[#E6EFEB] p-3">
                <div className="font-bold text-[#173D35] dark:text-[#00C99A]">Top Customer Demand</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Category: <strong>{topCategory}</strong> • Expertise: <strong>{topExpertise}</strong> • Top Service: <strong>{topService}</strong>.
                </p>
              </div>
              <div className="rounded-xl bg-white/90 dark:bg-slate-900/60 border border-[#E6EFEB] p-3">
                <div className="font-bold text-amber-800 dark:text-amber-300">Unfulfilled Demand to Introduce</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {data.unfulfilledRequests.length > 0
                    ? `Customers searched for "${data.unfulfilledRequests[0].query}" (${data.unfulfilledRequests[0].locality}) with 0 matches — consider adding this expertise.`
                    : 'All recent searches matched active experts.'}
                </p>
              </div>
              <div className="rounded-xl bg-white/90 dark:bg-slate-900/60 border border-[#E6EFEB] p-3">
                <div className="font-bold text-sky-800 dark:text-sky-300">City Expansion Signal</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {data.demandByCity.filter((c) => c.label !== 'Chennai').length > 0
                    ? `Emerging outside-Chennai searches in ${data.demandByCity.filter((c) => c.label !== 'Chennai').map((c) => `${c.label} (${c.count})`).join(', ')}.`
                    : 'Current demand is concentrated in Chennai pilot localities.'}
                </p>
              </div>
            </div>
          </div>

          {/* Contextual Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {(view === 'overview' || view === 'expertise' || view === 'search-trends') && (
              <HorizontalBarCard title="Most Searched Expertise" subtitle="Ranked by deduplicated customer searches" rows={data.searchesByExpertise} />
            )}
            {(view === 'overview' || view === 'services') && (
              <HorizontalBarCard title="Most Booked Services" subtitle="Actual platform bookings per service" rows={data.bookingsByService} />
            )}
            {(view === 'overview' || view === 'category-perf') && (
              <HorizontalBarCard title="Category-wise Demand" subtitle="Searches grouped by parent category" rows={data.searchesByCategory} />
            )}
            {(view === 'overview' || view === 'localities' || view === 'city-expansion') && (
              <HorizontalBarCard
                title={view === 'city-expansion' ? 'Demand by City (Expansion Signals)' : 'Locality-wise Demand'}
                subtitle="Search volume by location"
                rows={view === 'city-expansion' ? data.demandByCity : data.demandByLocality}
              />
            )}
          </div>

          {/* Demand vs. Expert Supply & Coverage Gaps Table */}
          {(view === 'overview' || view === 'localities' || view === 'availability' || view === 'gaps') && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[#173D35] dark:text-white">
                <Compass className="h-4 w-4 text-[#00C99A]" /> Demand vs. Active Expert Availability by Location
              </div>
              <DataTable
                data={view === 'gaps' ? filteredSupply.filter((l) => l.gapScore > 0 || l.expertsAvailable === 0) : filteredSupply}
                columns={supplyColumns}
                searchPlaceholder="Search locality or PIN code..."
                searchText={(r) => `${r.locality} ${r.city} ${r.pincode}`}
                emptyMessage="No coverage gaps detected for this filter."
              />
            </div>
          )}

          {/* Unfulfilled Requests / Search Stream Table */}
          {(view === 'overview' || view === 'unfulfilled' || view === 'search-trends' || view === 'city-expansion') && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[#173D35] dark:text-white">
                <BarChart3 className="h-4 w-4 text-[#00C99A]" />
                {view === 'unfulfilled' ? 'Unfulfilled Service Requests (Zero Matches)' : 'Recorded Customer Search Events'}
              </div>
              <DataTable
                data={view === 'unfulfilled' ? filteredEvents.filter((e) => e.resultsCount === 0) : filteredEvents}
                columns={eventColumns}
                searchPlaceholder="Search query, category, expertise, or locality..."
                searchText={(r) => `${r.query} ${r.categoryName} ${r.expertiseName} ${r.locality} ${r.city}`}
                emptyMessage="No recorded search events match this filter."
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
