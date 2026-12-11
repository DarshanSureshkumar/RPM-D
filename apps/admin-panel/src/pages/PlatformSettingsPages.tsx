import React, { useState, useEffect } from 'react';
import { MapPin, Download, RotateCcw } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { apiRequest } from '../services/apiClient';
import { ADMIN_ROLES, ALL_PERMISSIONS, ROLE_PERMISSIONS, type ActivityLog } from '../types/admin';
import { PageHeader, StatusBadge, DataTable, type ColumnDef } from '../components/ui/AdminUI';

/* 07A. CITIES & SERVICE AREAS (CHENNAI-FIRST + CONFIGURABLE EXPANSION) */
export function CitiesServiceAreasPage() {
  const { cities, setCities, hasPermission, logActivity, addToast } = useAdmin();
  const [form, setForm] = useState({ city: 'Chennai', state: 'Tamil Nadu', locality: '', pincode: '', travelCharge: '150' });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.locality.trim() || !form.pincode.trim()) return;
    setCities((prev) => [
      ...prev,
      {
        id: `loc-${Date.now()}`,
        city: form.city.trim(),
        state: form.state.trim(),
        locality: form.locality.trim(),
        pincode: form.pincode.trim(),
        onlineEligible: true,
        customerLocationEligible: true,
        travelCharge: Number(form.travelCharge) || 0,
        providersCount: 0,
        active: true,
      },
    ]);
    logActivity('Added Service Area', `${form.locality}, ${form.city} (${form.pincode})`, 'None', 'Active', 'Configured via Platform Settings');
    addToast(`Added ${form.locality} (${form.pincode}) to serviceable areas.`, 'success');
    setForm({ ...form, locality: '', pincode: '' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cities & Service Areas"
        subtitle="Chennai, Tamil Nadu configured for initial launch. Add future cities/localities via configuration — no code changes required."
      />
      {hasPermission('settings.manage') && (
        <form onSubmit={handleAdd} className="admin-card p-4 grid grid-cols-1 gap-2 sm:grid-cols-6 text-xs">
          <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="State" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          <input required value={form.locality} onChange={(e) => setForm({ ...form, locality: e.target.value })} placeholder="Locality (e.g. Porur)" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          <input required value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} placeholder="PIN (e.g. 600116)" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          <input type="number" value={form.travelCharge} onChange={(e) => setForm({ ...form, travelCharge: e.target.value })} placeholder="Travel ₹" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          <button type="submit" className="rounded-lg bg-emerald-800 px-3 py-2 font-semibold text-white cursor-pointer">+ Add Area</button>
        </form>
      )}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        {cities.map((c) => (
          <div key={c.id} className="admin-card p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-emerald-700" />
                {c.locality}, {c.city}
              </span>
              <StatusBadge status={c.active ? 'Active' : 'Inactive'} />
            </div>
            <div className="text-slate-500">{c.state} • PIN {c.pincode} • {c.providersCount} providers</div>
            <div className="text-slate-500">
              Online: {c.onlineEligible ? 'Yes' : 'No'} • Customer Location: {c.customerLocationEligible ? `Yes (Travel ₹${c.travelCharge})` : 'No'}
            </div>
            {hasPermission('settings.manage') && (
              <button
                onClick={() => {
                  setCities((prev) => prev.map((x) => (x.id === c.id ? { ...x, active: !x.active } : x)));
                  addToast(`Updated status for ${c.locality}, ${c.city}.`, 'info');
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 font-semibold cursor-pointer"
              >
                {c.active ? 'Deactivate Area' : 'Activate Area'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* 07B. ADMIN USERS & GRANULAR PERMISSIONS */
export function AdminUsersPermissionsPage() {
  const { adminUsers, currentRole, setCurrentRole } = useAdmin();
  return (
    <div className="space-y-5">
      <PageHeader title="Admin Users & Permissions" subtitle="Four initial roles with granular backend-aligned permission matrix" />

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-900 text-[11px] uppercase text-slate-500 border-b border-slate-100 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Granular Permission</th>
              {ADMIN_ROLES.map((r) => (
                <th key={r} className="px-4 py-3 text-center">
                  <button onClick={() => setCurrentRole(r)} className={`rounded-md px-2 py-0.5 cursor-pointer ${currentRole === r ? 'bg-emerald-800 text-white' : ''}`}>
                    {r}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ALL_PERMISSIONS.map((p) => (
              <tr key={p.key}>
                <td className="px-4 py-2.5">
                  <div className="font-mono font-semibold text-emerald-800 dark:text-emerald-400">{p.key}</div>
                  <div className="text-[11px] text-slate-500">{p.label}</div>
                </td>
                {ADMIN_ROLES.map((r) => (
                  <td key={r} className="px-4 py-2.5 text-center font-bold">
                    {ROLE_PERMISSIONS[r].includes(p.key) ? (
                      <span className="text-emerald-700">✓</span>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-700">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {adminUsers.map((u) => (
          <div key={u.id} className="admin-card p-4 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold">{u.name}</div>
              <div className="text-slate-500">{u.email} • {u.role} • {u.lastLogin}</div>
            </div>
            <StatusBadge status={u.status} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* 07C-F. BOOKING POLICIES / PAYMENT CONFIG / COMMISSION CONFIG / GENERAL SETTINGS */
export function PolicySettingsPage({ tab }: { tab: 'booking' | 'payment' | 'commission' | 'general' }) {
  const { policies, setPolicies, hasPermission, logActivity, addToast, resetDemoData } = useAdmin();
  const canEdit = tab === 'commission' ? hasPermission('commission.manage') : hasPermission('settings.manage');
  const [aboutForm, setAboutForm] = useState({
    companyName: 'RPM Services Technologies Pvt. Ltd.',
    tagline: 'Connecting people with expertise',
    heroSummary: "Connecting people with verified independent experts and professional services — seamlessly online, at the expert's location, or at your doorstep.",
    description: 'RPM is a multi-category professional services and expertise marketplace built to make discovering, comparing, and booking trusted specialists effortless.',
    address: '42, Sardar Patel Road, Adyar, Chennai, Tamil Nadu 600020',
    helpline: '+91 44 4812 9300',
    supportPhone: '+91 98409 72145',
    email: 'support@rpmplatform.in',
    website: 'www.rpmplatform.in',
    supportHours: 'Mon – Sat, 9:00 AM – 8:00 PM IST',
  });
  const [savingAbout, setSavingAbout] = useState(false);

  useEffect(() => {
    if (tab !== 'general') return;
    apiRequest<typeof aboutForm>('/api/v1/public/about')
      .then((data) => {
        if (data?.companyName) setAboutForm((prev) => ({ ...prev, ...data }));
      })
      .catch(() => {});
  }, [tab]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'general') {
      setSavingAbout(true);
      try {
        await apiRequest('/api/v1/about', {
          method: 'PATCH',
          body: JSON.stringify(aboutForm),
        });
        logActivity('Updated About & General Settings', aboutForm.companyName, 'Previous Config', aboutForm.email, 'Synced to Booking Website, Customer App & Expertise App');
        addToast('General Settings & About Info saved and synced across all 4 apps!', 'success');
      } catch (err) {
        addToast(err instanceof Error ? err.message : 'Failed to sync About info', 'error');
      } finally {
        setSavingAbout(false);
      }
      return;
    }
    logActivity(`Updated ${tab} settings`, policies.platformName, 'Previous Config', 'Saved Config', `Updated ${tab} policies`);
    addToast('Configuration saved & logged.', 'success');
  };

  const inputCls = 'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs';

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          tab === 'booking'
            ? 'Booking Policies'
            : tab === 'payment'
              ? 'Payment Configuration'
              : tab === 'commission'
                ? 'Commission Configuration'
                : 'General Settings'
        }
        subtitle={canEdit ? 'Editable configuration persisted to localStorage' : 'Read-only for current admin role'}
      />

      <form onSubmit={handleSave} className="admin-card p-5 max-w-2xl space-y-4 text-xs">
        {tab === 'booking' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="block font-semibold mb-1">Lead Time (Hours)</label><input type="number" disabled={!canEdit} value={policies.leadTimeHours} onChange={(e) => setPolicies({ ...policies, leadTimeHours: Number(e.target.value) })} className={inputCls} /></div>
            <div><label className="block font-semibold mb-1">Cancellation Window (Hours)</label><input type="number" disabled={!canEdit} value={policies.cancellationWindowHours} onChange={(e) => setPolicies({ ...policies, cancellationWindowHours: Number(e.target.value) })} className={inputCls} /></div>
            <div><label className="block font-semibold mb-1">Rescheduling Window (Hours)</label><input type="number" disabled={!canEdit} value={policies.rescheduleWindowHours} onChange={(e) => setPolicies({ ...policies, rescheduleWindowHours: Number(e.target.value) })} className={inputCls} /></div>
            <div><label className="block font-semibold mb-1">Provider Response Deadline (Hours)</label><input type="number" disabled={!canEdit} value={policies.providerResponseDeadlineHours} onChange={(e) => setPolicies({ ...policies, providerResponseDeadlineHours: Number(e.target.value) })} className={inputCls} /></div>
            <div><label className="block font-semibold mb-1">Slot Reservation Expiry (Mins)</label><input type="number" disabled={!canEdit} value={policies.slotReservationExpiryMins} onChange={(e) => setPolicies({ ...policies, slotReservationExpiryMins: Number(e.target.value) })} className={inputCls} /></div>
            <div><label className="block font-semibold mb-1">No-Show Penalty (%)</label><input type="number" disabled={!canEdit} value={policies.noShowPenaltyPct} onChange={(e) => setPolicies({ ...policies, noShowPenaltyPct: Number(e.target.value) })} className={inputCls} /></div>
          </div>
        )}

        {tab === 'payment' && (
          <div className="space-y-3">
            <div><label className="block font-semibold mb-1">Gateway Mode (No live keys in frontend)</label><input disabled value={policies.paymentGatewayMode} className={inputCls} /></div>
            <div><label className="block font-semibold mb-1">Supported Payment Methods</label><input disabled value={policies.supportedMethods.join(', ')} className={inputCls} /></div>
            <div><label className="block font-semibold mb-1">Provider Payout Cycle</label><input disabled={!canEdit} value={policies.payoutCycle} onChange={(e) => setPolicies({ ...policies, payoutCycle: e.target.value })} className={inputCls} /></div>
          </div>
        )}

        {tab === 'commission' && (
          <div>
            <label className="block font-semibold mb-1">Default Platform Commission (%)</label>
            <input type="number" disabled={!canEdit} value={policies.defaultCommissionPct} onChange={(e) => setPolicies({ ...policies, defaultCommissionPct: Number(e.target.value) })} className={inputCls} />
          </div>
        )}

        {tab === 'general' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div><label className="block font-semibold mb-1">Platform Name</label><input disabled={!canEdit} value={policies.platformName} onChange={(e) => setPolicies({ ...policies, platformName: e.target.value })} className={inputCls} /></div>
              <div><label className="block font-semibold mb-1">Primary Launch City</label><input disabled={!canEdit} value={policies.primaryCity} onChange={(e) => setPolicies({ ...policies, primaryCity: e.target.value })} className={inputCls} /></div>
              <div><label className="block font-semibold mb-1">Currency</label><input disabled value={policies.currency} className={inputCls} /></div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-emerald-900 dark:text-emerald-200">About RPM &amp; Public Contact Details</h3>
                <p className="text-[11px] text-slate-500">Live synced to Booking Website, Customer App, and Expertise App via /api/v1/public/about</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className="block font-semibold mb-1">Company Legal Name</label><input disabled={!canEdit} value={aboutForm.companyName} onChange={(e) => setAboutForm({ ...aboutForm, companyName: e.target.value })} className={inputCls} /></div>
                <div><label className="block font-semibold mb-1">Brand Tagline</label><input disabled={!canEdit} value={aboutForm.tagline} onChange={(e) => setAboutForm({ ...aboutForm, tagline: e.target.value })} className={inputCls} /></div>
              </div>
              <div><label className="block font-semibold mb-1">Company Description</label><textarea rows={3} disabled={!canEdit} value={aboutForm.description} onChange={(e) => setAboutForm({ ...aboutForm, description: e.target.value })} className={inputCls} /></div>
              <div><label className="block font-semibold mb-1">Office Address</label><input disabled={!canEdit} value={aboutForm.address} onChange={(e) => setAboutForm({ ...aboutForm, address: e.target.value })} className={inputCls} /></div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className="block font-semibold mb-1">Helpline Number</label><input disabled={!canEdit} value={aboutForm.helpline} onChange={(e) => setAboutForm({ ...aboutForm, helpline: e.target.value })} className={inputCls} /></div>
                <div><label className="block font-semibold mb-1">Support Desk Mobile</label><input disabled={!canEdit} value={aboutForm.supportPhone} onChange={(e) => setAboutForm({ ...aboutForm, supportPhone: e.target.value })} className={inputCls} /></div>
                <div><label className="block font-semibold mb-1">Support Email</label><input disabled={!canEdit} value={aboutForm.email} onChange={(e) => setAboutForm({ ...aboutForm, email: e.target.value })} className={inputCls} /></div>
                <div><label className="block font-semibold mb-1">Website</label><input disabled={!canEdit} value={aboutForm.website} onChange={(e) => setAboutForm({ ...aboutForm, website: e.target.value })} className={inputCls} /></div>
              </div>
              <div><label className="block font-semibold mb-1">Support Hours</label><input disabled={!canEdit} value={aboutForm.supportHours} onChange={(e) => setAboutForm({ ...aboutForm, supportHours: e.target.value })} className={inputCls} /></div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          {canEdit && <button type="submit" disabled={savingAbout} className="rounded-xl bg-emerald-800 px-5 py-2.5 font-semibold text-white cursor-pointer">{savingAbout ? 'Syncing...' : 'Save Settings'}</button>}
          {tab === 'general' && canEdit && (
            <button type="button" onClick={resetDemoData} className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 font-semibold text-rose-700 cursor-pointer">
              <RotateCcw className="h-3.5 w-3.5" /> Reset Chennai Sample Data
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/* 07G. ACTIVITY LOGS */
export function ActivityLogsPage() {
  const { activityLogs, exportCsv } = useAdmin();
  const columns: ColumnDef<ActivityLog>[] = [
    { key: 'time', header: 'Timestamp', render: (r) => <span className="text-slate-500">{r.timestamp}</span> },
    { key: 'actor', header: 'Actor & Role', render: (r) => <div><div className="font-semibold">{r.actor}</div><div className="text-[11px] text-emerald-700 dark:text-emerald-400">{r.role}</div></div> },
    { key: 'action', header: 'Action & Record', render: (r) => <div><div className="font-semibold">{r.action}</div><div className="text-[11px] text-slate-500">{r.relatedRecord}</div></div> },
    { key: 'diff', header: 'Previous → New', render: (r) => <span className="font-mono text-[11px]"><span className="text-rose-600">{r.previousValue}</span> → <span className="text-emerald-700 font-semibold">{r.newValue}</span></span> },
    { key: 'reason', header: 'Reason', render: (r) => <span>{r.reason}</span> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Activity Logs"
        subtitle="Audit trail of sensitive admin actions with actor, before/after values, timestamp, and mandatory reason"
        actions={
          <button
            onClick={() =>
              exportCsv(
                'rpm-dscheduling-activity-logs.csv',
                ['Timestamp', 'Actor', 'Role', 'Action', 'Record', 'Previous', 'New', 'Reason'],
                activityLogs.map((l) => [l.timestamp, l.actor, l.role, l.action, l.relatedRecord, l.previousValue, l.newValue, l.reason])
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Logs CSV
          </button>
        }
      />
      <DataTable data={activityLogs} columns={columns} searchPlaceholder="Search actor, action, record, reason..." searchText={(r) => `${r.actor} ${r.action} ${r.relatedRecord} ${r.reason}`} />
    </div>
  );
}
