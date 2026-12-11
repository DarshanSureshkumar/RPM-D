import React, { useState, useMemo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  Home,
  Menu,
  X,
  Info,
  Sun,
  Moon,
  Shield,
  Lock,
  LayoutDashboard,
  Users,
  Briefcase,
  CalendarDays,
  IndianRupee,
  MessageSquare,
  Settings,
  Smartphone,
  Scale,
  BarChart3,
  LogOut,
} from 'lucide-react';
import { SIDEBAR_GROUPS, ADMIN_ROLES, type ModuleKey, type DateFilterPreset } from '../../types/admin';
import { useAdmin } from '../../context/AdminContext';
import { RpmLogo } from '../brand/RpmLogo';
import type { AdminSession } from '../../services/apiClient';

const GROUP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  users: Users,
  'customer-app': Smartphone,
  services: Briefcase,
  bookings: CalendarDays,
  finance: IndianRupee,
  support: MessageSquare,
  settings: Settings,
  disputes: Scale,
  'demand-analytics': BarChart3,
};

export function AdminShell({
  children,
  adminSession,
  onLogout,
}: {
  children: React.ReactNode;
  adminSession: AdminSession;
  onLogout: () => void;
}) {
  const {
    activeModule,
    navigate,
    sidebarCollapsed,
    setSidebarCollapsed,
    darkMode,
    toggleDarkMode,
    currentRole,
    setCurrentRole,
    canAccessModule,
    dateFilter,
    setDateFilter,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    customers,
    providers,
    services,
    bookings,
    refunds,
    tickets,
  } = useAdmin();

  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    dashboard: true,
    users: true,
    'customer-app': true,
    services: true,
    bookings: true,
    finance: false,
    support: false,
    settings: false,
    disputes: true,
    'demand-analytics': true,
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Pending action counters for sidebar badges
  const counters: Partial<Record<ModuleKey, number>> = {
    'provider-verification': providers.filter((p) => p.verificationStatus === 'Pending' || p.verificationStatus === 'Correction Required').length,
    'service-approval': services.filter((s) => s.approvalStatus === 'Pending').length,
    'bookings-pending': bookings.filter((b) => b.bookingStatus === 'Requested' || b.bookingStatus === 'Awaiting Provider Response').length,
    'bookings-disputes': bookings.filter((b) => b.bookingStatus === 'Disputed').length,
    refunds: refunds.filter((r) => r.status === 'Pending Approval').length,
    'support-tickets': tickets.filter((t) => t.status === 'Open').length,
  };

  const totalPending =
    (counters['provider-verification'] || 0) +
    (counters['service-approval'] || 0) +
    (counters.refunds || 0) +
    (counters['support-tickets'] || 0);

  const activeInfo = useMemo(() => {
    for (const grp of SIDEBAR_GROUPS) {
      const found = grp.items.find((i) => i.key === activeModule);
      if (found) return { group: `${grp.num}. ${grp.label}`, item: found };
    }
    return { group: '01. Dashboard', item: { key: 'business-overview' as ModuleKey, label: 'Business Overview' } };
  }, [activeModule]);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { pages: [], customers: [], providers: [], bookings: [] };
    return {
      pages: SIDEBAR_GROUPS.flatMap((g) => g.items)
        .filter((i) => i.label.toLowerCase().includes(q))
        .slice(0, 5),
      customers: customers.filter((c) => c.name.toLowerCase().includes(q) || c.locality.toLowerCase().includes(q)).slice(0, 2),
      providers: providers.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)).slice(0, 2),
      bookings: bookings.filter((b) => b.bookingId.toLowerCase().includes(q)).slice(0, 2),
    };
  }, [globalQuery, customers, providers, bookings]);

  const renderSidebar = (isMobile = false) => (
    <div className="flex h-full flex-col bg-emerald-950 text-emerald-50">
      <div className="flex h-15 items-center justify-between border-b border-white/10 px-4">
        <RpmLogo
          variant="dark"
          compact={sidebarCollapsed && !isMobile}
          subtitle="SERVICES ADMIN"
          size="sm"
        />
        {!isMobile ? (
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="rounded-lg p-1.5 text-emerald-200 hover:bg-white/10 cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        ) : (
          <button onClick={() => setMobileOpen(false)} className="p-1.5 text-emerald-200 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2">
        {SIDEBAR_GROUPS.map((grp) => {
          const Icon = GROUP_ICONS[grp.id] || LayoutDashboard;
          const isOpen = !!expanded[grp.id];
          const groupAllowed = grp.items.some((i) => canAccessModule(i.key));
          return (
            <div key={grp.id} className={!sidebarCollapsed || isMobile ? 'rpm-menu-group space-y-1' : 'space-y-0.5'}>
              {(!sidebarCollapsed || isMobile) ? (
                <button
                  onClick={() => setExpanded((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }))}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                    groupAllowed ? 'text-[#E6D9BF] hover:text-white' : 'text-emerald-400/40'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#BA9F71]" />
                    <span className="truncate">{grp.num}. {grp.label}</span>
                  </span>
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-[#BA9F71]" /> : <ChevronRight className="h-3.5 w-3.5 text-[#BA9F71]/70" />}
                </button>
              ) : (
                <div className="flex justify-center py-1 text-[#BA9F71]" title={`${grp.num}. ${grp.label}`}>
                  <Icon className="h-4 w-4" />
                </div>
              )}

              {(isOpen || (sidebarCollapsed && !isMobile)) && (
                <div className={!sidebarCollapsed || isMobile ? 'rpm-menu-sublist space-y-0.5' : 'space-y-0.5 pl-1'}>
                  {grp.items.map((item) => {
                    const active = activeModule === item.key;
                    const allowed = canAccessModule(item.key);
                    const badge = counters[item.key] || 0;
                    return (
                      <button
                        key={item.key}
                        onClick={() => {
                          navigate(item.key);
                          if (isMobile) setMobileOpen(false);
                        }}
                        title={item.label}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-all cursor-pointer ${
                          active
                            ? 'rpm-menu-item-active font-semibold text-white'
                            : !allowed
                              ? 'border border-transparent text-emerald-300/35 hover:bg-white/5'
                              : 'border border-transparent text-emerald-100/85 hover:border-[#BA9F71]/30 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{!sidebarCollapsed || isMobile ? item.label : item.label.slice(0, 2)}</span>
                        {(!sidebarCollapsed || isMobile) && !allowed && <Lock className="h-3 w-3 shrink-0 opacity-60" />}
                        {(!sidebarCollapsed || isMobile) && allowed && badge > 0 && (
                          <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {(!sidebarCollapsed || isMobile) && (
        <div className="border-t border-white/10 p-3 text-[11px] text-emerald-200/80">
          <div className="flex items-center gap-1.5 font-semibold text-white">
            <Shield className="h-3.5 w-3.5 text-emerald-400" />
            {currentRole}
          </div>
          <p className="mt-0.5 text-[10px] text-emerald-200/60">Chennai Pilot • Services Only</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F3EC] dark:bg-[#0E0C09] text-[#14120E] dark:text-slate-100">
      <aside className={`hidden lg:block lg:shrink-0 transition-all duration-200 ${sidebarCollapsed ? 'lg:w-16' : 'lg:w-68'}`}>
        <div className="sticky top-0 h-screen">{renderSidebar(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/50">
          <div className="w-72 h-full">{renderSidebar(true)}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-15 flex-wrap items-center justify-between gap-2 border-b border-[#E9E0D0] dark:border-slate-800 bg-white/95 dark:bg-[#1A1611]/95 px-4 py-2 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-2.5 flex-1">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 lg:hidden cursor-pointer">
              <Menu className="h-4 w-4" />
            </button>

            <div className="relative w-48 sm:w-72 md:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search pages, customers, providers, bookings..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-700"
              />
              {searchOpen && globalQuery.trim() && (
                <div className="absolute left-0 right-0 top-10 z-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1611] p-2.5 shadow-xl text-xs space-y-1">
                  {searchResults.pages.map((p) => (
                    <button key={p.key} onMouseDown={() => { navigate(p.key); setGlobalQuery(''); }} className="flex w-full justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer">
                      <span className="font-semibold">{p.label}</span>
                      <span className="text-[10px] text-emerald-700">Page</span>
                    </button>
                  ))}
                  {searchResults.providers.map((p) => (
                    <button key={p.id} onMouseDown={() => { navigate('providers'); setGlobalQuery(''); }} className="flex w-full justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer">
                      <span>{p.name}</span>
                      <span className="text-[10px] text-slate-500">Provider</span>
                    </button>
                  ))}
                  {searchResults.customers.map((c) => (
                    <button key={c.id} onMouseDown={() => { navigate('customers'); setGlobalQuery(''); }} className="flex w-full justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer">
                      <span>{c.name} ({c.locality})</span>
                      <span className="text-[10px] text-slate-500">Customer</span>
                    </button>
                  ))}
                  {searchResults.bookings.map((b) => (
                    <button key={b.id} onMouseDown={() => { navigate('bookings-all'); setGlobalQuery(''); }} className="flex w-full justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer">
                      <span>{b.bookingId}</span>
                      <span className="text-[10px] text-slate-500">Booking</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Date Range Filter + Controls */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilterPreset)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="this-month">This Month</option>
              <option value="prev-month">Previous Month</option>
              <option value="custom">Custom Date Range</option>
            </select>

            {dateFilter === 'custom' && (
              <div className="flex items-center gap-1 text-[11px]">
                <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1" />
                <span>to</span>
                <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1" />
              </div>
            )}

            <button onClick={toggleDarkMode} title="Toggle Theme" className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 cursor-pointer">
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
            </button>

            <div className="relative">
              <button onClick={() => { setNotifOpen(!notifOpen); setProfileOpen(false); }} className="relative rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 cursor-pointer">
                <Bell className="h-4 w-4" />
                {totalPending > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-700 px-1 text-[9px] font-bold text-white">
                    {totalPending}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-10 z-40 w-68 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1611] p-3 shadow-xl text-xs space-y-2">
                  <div className="font-bold">Pending Action Queue ({totalPending})</div>
                  <button onClick={() => { setNotifOpen(false); navigate('provider-verification'); }} className="block w-full rounded-lg bg-slate-50 dark:bg-slate-900 p-2 text-left cursor-pointer">
                    Provider Verifications: <strong>{counters['provider-verification']}</strong>
                  </button>
                  <button onClick={() => { setNotifOpen(false); navigate('service-approval'); }} className="block w-full rounded-lg bg-slate-50 dark:bg-slate-900 p-2 text-left cursor-pointer">
                    Service Approvals: <strong>{counters['service-approval']}</strong>
                  </button>
                  <button onClick={() => { setNotifOpen(false); navigate('refunds'); }} className="block w-full rounded-lg bg-slate-50 dark:bg-slate-900 p-2 text-left cursor-pointer">
                    Refund Approvals: <strong>{counters.refunds}</strong>
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button onClick={() => { setProfileOpen(!profileOpen); setNotifOpen(false); }} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 cursor-pointer">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-800 text-[11px] font-bold text-white">
                  {adminSession.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden text-left sm:block">
                  <div className="text-xs font-bold leading-none">{adminSession.name}</div>
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-400 leading-none mt-0.5">
                    {adminSession.adminId} • {currentRole}
                  </div>
                </div>
              </button>
              {profileOpen && (
                <div className="absolute right-0 top-11 z-40 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1611] p-2 shadow-xl text-xs">
                  <div className="px-2 pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-800">
                    <div className="font-bold text-slate-900 dark:text-white">{adminSession.name}</div>
                    <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">{adminSession.adminId}</div>
                  </div>
                  <div className="px-2 pb-1 text-[10px] font-bold uppercase text-slate-400">Switch Admin Role</div>
                  {ADMIN_ROLES.map((r) => (
                    <button
                      key={r}
                      onClick={() => { setCurrentRole(r); setProfileOpen(false); }}
                      className={`flex w-full justify-between rounded-lg px-2.5 py-1.5 text-left cursor-pointer ${
                        currentRole === r ? 'bg-emerald-800 font-semibold text-white' : 'hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      <span>{r}</span>
                      {currentRole === r && <span>✓</span>}
                    </button>
                  ))}
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => { setProfileOpen(false); onLogout(); }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-4 sm:px-6">
          <div className="mx-auto max-w-[1440px]">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <button onClick={() => navigate('business-overview')} className="inline-flex items-center gap-1 hover:text-emerald-700 cursor-pointer">
                  <Home className="h-3.5 w-3.5" />
                  <span>Admin</span>
                </button>
                <ChevronRight className="h-3.5 w-3.5" />
                <span>{activeInfo.group}</span>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="rounded-md bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 font-semibold text-emerald-900 dark:text-emerald-300">
                  {activeInfo.item.label}
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-3 py-1 text-[11px] font-medium text-emerald-900 dark:text-emerald-300">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>Chennai Launch Sample Data (Isolated LocalStorage Layer — Spring Boot API Pending)</span>
              </div>
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
