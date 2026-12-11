import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Scale,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ShieldAlert,
  FileText,
  Plus,
  Send,
  Paperclip,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { apiRequest } from '../services/apiClient';
import {
  PageHeader,
  KpiCard,
  StatusBadge,
  DataTable,
  DetailDrawer,
  Modal,
  type ColumnDef,
} from '../components/ui/AdminUI';

export type DisputeView =
  | 'all'
  | 'customer'
  | 'expert'
  | 'payment'
  | 'quality'
  | 'noshow'
  | 'refunds'
  | 'investigation'
  | 'resolved'
  | 'escalated'
  | 'history';

export type DisputeStatus =
  | 'New'
  | 'Under Review'
  | 'Awaiting Information'
  | 'Investigation'
  | 'Resolution Proposed'
  | 'Resolved'
  | 'Escalated';

interface DisputeHistoryEntry {
  date: string;
  actor: string;
  action: string;
  status: string;
  note: string;
}

interface DisputeRecord {
  id: string;
  disputeCode: string;
  bookingId: string;
  customerName: string;
  customerPhone: string;
  providerId: string;
  providerName: string;
  serviceName: string;
  category: string;
  raisedBy: 'Customer' | 'Expert';
  description: string;
  submittedAt: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  severity: 'Minor' | 'Moderate' | 'Major' | 'Critical';
  status: DisputeStatus;
  assignedAdmin: string;
  slaDeadline: string;
  paymentAmount: number;
  paymentStatus: string;
  refundRequested: number;
  refundStatus: string;
  evidence: string[];
  internalNotes: string;
  investigationFindings: string;
  resolutionDecision: string;
  resolvedAt?: string;
  resolutionHours?: number;
  history: DisputeHistoryEntry[];
}

const WORKFLOW_STEPS: DisputeStatus[] = [
  'New',
  'Under Review',
  'Awaiting Information',
  'Investigation',
  'Resolution Proposed',
  'Resolved',
];

const VIEW_TITLES: Record<DisputeView, { title: string; subtitle: string }> = {
  all: { title: 'All Disputes', subtitle: 'Centralized case management across bookings, customers, experts & payments' },
  customer: { title: 'Customer Complaints', subtitle: 'Disputes raised by customers via the Customer App' },
  expert: { title: 'Expert Complaints', subtitle: 'Disputes & incident reports raised by service providers' },
  payment: { title: 'Payment Disputes', subtitle: 'Billing, duplicate debit, and gateway settlement disputes' },
  quality: { title: 'Service Quality Issues', subtitle: 'Session duration, delivery quality & expectation disputes' },
  noshow: { title: 'No-show Reports', subtitle: 'Missed appointments and customer/provider no-show cases' },
  refunds: { title: 'Dispute Refund Requests', subtitle: 'Permission-controlled refund claims linked to disputes' },
  investigation: { title: 'Under Investigation', subtitle: 'Active cases under evidence review and fact-finding' },
  resolved: { title: 'Resolved Cases', subtitle: 'Completed resolutions with recorded decisions' },
  escalated: { title: 'Escalated Cases', subtitle: 'High-priority cases escalated to Operations / Super Admin' },
  history: { title: 'Resolution History', subtitle: 'Complete chronological audit trail of all dispute decisions' },
};

export function DisputeResolutionPage({ view }: { view: DisputeView }) {
  const { bookings, adminUsers, currentRole, hasPermission, logActivity, addToast } = useAdmin();
  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [findingsDraft, setFindingsDraft] = useState('');
  const [decisionDraft, setDecisionDraft] = useState('');
  const [evidenceInput, setEvidenceInput] = useState('');
  const [infoPrompt, setInfoPrompt] = useState('');

  // Create Dispute modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newBookingId, setNewBookingId] = useState(bookings[0]?.bookingId || 'RDS-BK-9101');
  const [newCategory, setNewCategory] = useState('Service Quality');
  const [newRaisedBy, setNewRaisedBy] = useState<'Customer' | 'Expert'>('Customer');
  const [newPriority, setNewPriority] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('High');
  const [newRefund, setNewRefund] = useState('0');
  const [newDesc, setNewDesc] = useState('');

  const fetchDisputes = useCallback(async () => {
    try {
      setError('');
      const data = await apiRequest<DisputeRecord[]>('/api/v1/disputes');
      if (Array.isArray(data)) setDisputes(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach /api/v1/disputes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDisputes();
  }, [fetchDisputes]);

  const selected = useMemo(
    () => (selectedId ? disputes.find((d) => d.id === selectedId) || null : null),
    [selectedId, disputes]
  );

  useEffect(() => {
    if (selected) {
      setNoteDraft(selected.internalNotes || '');
      setFindingsDraft(selected.investigationFindings || '');
      setDecisionDraft(selected.resolutionDecision || '');
      setEvidenceInput('');
      setInfoPrompt('');
    }
  }, [selected?.id]);

  // Dashboard Metrics
  const stats = useMemo(() => {
    const open = disputes.filter((d) => d.status !== 'Resolved').length;
    const investigating = disputes.filter((d) => d.status === 'Investigation' || d.status === 'Under Review').length;
    const awaiting = disputes.filter((d) => d.status === 'Awaiting Information').length;
    const escalated = disputes.filter((d) => d.status === 'Escalated').length;
    const resolved = disputes.filter((d) => d.status === 'Resolved').length;
    const resolvedWithHours = disputes.filter((d) => d.resolutionHours && d.resolutionHours > 0);
    const avgHrs = resolvedWithHours.length
      ? (resolvedWithHours.reduce((s, d) => s + (d.resolutionHours || 0), 0) / resolvedWithHours.length).toFixed(1)
      : '0.0';
    return { open, investigating, awaiting, escalated, resolved, avgHrs };
  }, [disputes]);

  const filtered = useMemo(() => {
    return disputes.filter((d) => {
      if (priorityFilter !== 'All' && d.priority !== priorityFilter) return false;
      if (view === 'customer') return d.raisedBy === 'Customer';
      if (view === 'expert') return d.raisedBy === 'Expert';
      if (view === 'payment') return d.category === 'Payment Dispute';
      if (view === 'quality') return d.category === 'Service Quality';
      if (view === 'noshow') return d.category === 'No-show Report';
      if (view === 'refunds') return d.refundRequested > 0 || d.category === 'Refund Request';
      if (view === 'investigation') return d.status === 'Investigation' || d.status === 'Under Review';
      if (view === 'resolved' || view === 'history') return d.status === 'Resolved';
      if (view === 'escalated') return d.status === 'Escalated';
      return true;
    });
  }, [disputes, view, priorityFilter]);

  const patchDispute = async (
    id: string,
    patch: Record<string, unknown>,
    successMsg: string
  ) => {
    try {
      const updated = await apiRequest<DisputeRecord>(`/api/v1/disputes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...patch,
          actor: 'Kavya Sharma',
          role: currentRole,
        }),
      });
      setDisputes((prev) => prev.map((d) => (d.id === id ? updated : d)));
      logActivity(
        String(patch.actionLabel || 'Updated Dispute'),
        updated.disputeCode,
        '-',
        updated.status,
        String(patch.note || successMsg)
      );
      addToast(successMsg, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleCreateDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) {
      addToast('Please describe the dispute.', 'error');
      return;
    }
    try {
      const created = await apiRequest<DisputeRecord>('/api/v1/disputes', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: newBookingId,
          category: newCategory,
          raisedBy: newRaisedBy,
          priority: newPriority,
          refundRequested: Number(newRefund) || 0,
          description: newDesc.trim(),
          assignedAdmin: 'Kavya Sharma',
        }),
      });
      setDisputes((prev) => [created, ...prev]);
      logActivity('Created Dispute Case', created.disputeCode, '-', 'New', newCategory);
      addToast(`Dispute ${created.disputeCode} created & linked to ${created.bookingId}.`, 'success');
      setNewDesc('');
      setCreateOpen(false);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Could not create dispute.', 'error');
    }
  };

  const columns: ColumnDef<DisputeRecord>[] = [
    {
      key: 'code',
      header: 'Dispute & Booking ID',
      sortValue: (r) => r.disputeCode,
      render: (r) => (
        <div>
          <div className="font-mono font-bold text-[#173D35] dark:text-[#00C99A]">{r.disputeCode}</div>
          <div className="text-[11px] font-mono text-slate-500">Booking: {r.bookingId}</div>
        </div>
      ),
    },
    {
      key: 'parties',
      header: 'Customer ↔ Expert',
      render: (r) => (
        <div>
          <div className="font-semibold">{r.customerName} ↔ {r.providerName}</div>
          <div className="text-[11px] text-slate-500 truncate max-w-xs">{r.category} • Raised by {r.raisedBy}</div>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority / SLA',
      render: (r) => (
        <div>
          <StatusBadge status={r.priority} tone={r.priority === 'Critical' || r.priority === 'High' ? 'red' : r.priority === 'Medium' ? 'amber' : 'slate'} />
          <div className="text-[10px] text-slate-500 mt-0.5">SLA: {r.slaDeadline}</div>
        </div>
      ),
    },
    {
      key: 'refund',
      header: 'Refund Claim',
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold">{r.refundRequested > 0 ? `₹${r.refundRequested.toLocaleString('en-IN')}` : '—'}</div>
          <div className="text-[10px] text-slate-500">{r.refundStatus}</div>
        </div>
      ),
    },
    { key: 'assigned', header: 'Assigned To', render: (r) => <span className="text-xs font-medium">{r.assignedAdmin}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Case',
      align: 'right',
      render: (r) => (
        <button
          onClick={() => setSelectedId(r.id)}
          className="rounded-lg bg-emerald-800 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-900 cursor-pointer"
        >
          Manage Case
        </button>
      ),
    },
  ];

  const meta = VIEW_TITLES[view];

  return (
    <div className="space-y-5">
      <PageHeader
        title={`⚖️ ${meta.title}`}
        subtitle={meta.subtitle}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={fetchDisputes}
              className="inline-flex items-center gap-1 rounded-xl border border-[#BFEFDB] bg-white px-3 py-2 text-xs font-semibold text-[#173D35] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[#00C99A]" /> Log Dispute Case
            </button>
          </div>
        }
      />

      {/* 6 Dispute Dashboard KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Total Open Disputes" value={stats.open} icon={Scale} iconClassName="bg-orange-50 text-orange-600 border-orange-200" />
        <KpiCard label="Under Investigation" value={stats.investigating} icon={FileText} iconClassName="bg-sky-50 text-sky-700 border-sky-200" />
        <KpiCard label="Awaiting Response" value={stats.awaiting} icon={Clock} iconClassName="bg-amber-50 text-amber-700 border-amber-200" />
        <KpiCard label="Escalated Cases" value={stats.escalated} icon={ShieldAlert} iconClassName="bg-rose-50 text-rose-700 border-rose-200" />
        <KpiCard label="Resolved Cases" value={stats.resolved} icon={CheckCircle2} iconClassName="bg-[#DDF8EC] text-[#0A8F6F] border-[#BFEFDB]" />
        <KpiCard label="Avg Resolution Time" value={`${stats.avgHrs}h`} hint="Resolved cases" icon={AlertTriangle} iconClassName="bg-violet-50 text-violet-700 border-violet-200" />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="admin-card p-6 space-y-3 animate-pulse">
          <div className="h-4 w-1/3 rounded bg-slate-200" />
          <div className="h-10 w-full rounded bg-slate-100" />
          <div className="h-10 w-full rounded bg-slate-100" />
        </div>
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          searchPlaceholder="Search by Dispute ID, Booking ID, customer, expert, or category..."
          searchText={(r) => `${r.disputeCode} ${r.bookingId} ${r.customerName} ${r.providerName} ${r.category} ${r.description}`}
          emptyMessage="No dispute cases match this filter."
          extraControls={
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
            >
              <option value="All">All Priorities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          }
        />
      )}

      {/* Full Case Management Drawer */}
      <DetailDrawer
        open={!!selected}
        onClose={() => setSelectedId(null)}
        title={selected ? `${selected.disputeCode} • ${selected.category}` : ''}
        subtitle={selected ? `Booking ${selected.bookingId} • Submitted ${selected.submittedAt}` : ''}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            {/* Workflow Stepper */}
            <div className="rounded-xl border border-[#BFEFDB] bg-[#F5FAF7] dark:bg-slate-900/50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-[#173D35] dark:text-white">Dispute Workflow</span>
                <StatusBadge status={selected.status} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WORKFLOW_STEPS.map((st) => {
                  const active = selected.status === st;
                  return (
                    <button
                      key={st}
                      onClick={() => patchDispute(selected.id, { status: st, actionLabel: `Moved to ${st}`, note: `Workflow status updated to ${st}` }, `Status changed to ${st}.`)}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-all ${
                        active
                          ? 'bg-[#00C99A] text-[#173D35]'
                          : 'border border-slate-200 bg-white text-slate-600 hover:border-[#00C99A]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Case Summary */}
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E6EFEB] p-3">
              <div><div className="text-slate-500">Customer</div><div className="font-semibold">{selected.customerName}</div><div className="text-[10px] text-slate-500">{selected.customerPhone}</div></div>
              <div><div className="text-slate-500">Expert</div><div className="font-semibold">{selected.providerName}</div><div className="text-[10px] text-slate-500">{selected.serviceName}</div></div>
              <div><div className="text-slate-500">Payment</div><div className="font-semibold">₹{selected.paymentAmount.toLocaleString('en-IN')} ({selected.paymentStatus})</div></div>
              <div><div className="text-slate-500">SLA Deadline</div><div className="font-semibold text-amber-700">{selected.slaDeadline}</div></div>
              <div className="col-span-2 pt-1 border-t border-slate-100">
                <div className="text-slate-500">Description</div>
                <p className="mt-0.5 text-slate-700 dark:text-slate-200">{selected.description}</p>
              </div>
            </div>

            {/* Assign / Reassign Admin */}
            <div className="rounded-xl border border-[#E6EFEB] bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-bold"><UserCheck className="h-3.5 w-3.5 text-[#0A8F6F]" /> Assigned Support Administrator</div>
              <div className="flex gap-2">
                <select
                  value={selected.assignedAdmin}
                  onChange={(e) => patchDispute(selected.id, { assignedAdmin: e.target.value, actionLabel: 'Reassigned Case', note: `Assigned to ${e.target.value}` }, `Assigned to ${e.target.value}.`)}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <option value="Unassigned">Unassigned</option>
                  {adminUsers.map((a) => <option key={a.id} value={a.name}>{a.name} ({a.role})</option>)}
                </select>
                <button
                  onClick={() => patchDispute(selected.id, { status: 'Escalated', priority: 'Critical', actionLabel: 'Escalated Case', note: 'Escalated to Operations / Super Admin' }, 'Case escalated.')}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white cursor-pointer"
                >
                  Escalate
                </button>
              </div>
            </div>

            {/* Request Information (Syncs Notification to Customer / Expertise App) */}
            <div className="rounded-xl border border-[#E6EFEB] bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-bold">Request Information (Notifies App)</div>
              <input
                value={infoPrompt}
                onChange={(e) => setInfoPrompt(e.target.value)}
                placeholder="Message to request proof or clarification..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => patchDispute(selected.id, { status: 'Awaiting Information', notifyParty: 'Customer', actionLabel: 'Requested Customer Info', note: infoPrompt || 'Please share supporting details in Customer App.' }, 'Notified Customer & moved to Awaiting Information.')}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#BFEFDB] bg-[#ECFBF4] py-1.5 font-semibold text-[#173D35] cursor-pointer"
                >
                  <Send className="h-3 w-3" /> Ask Customer
                </button>
                <button
                  onClick={() => patchDispute(selected.id, { status: 'Awaiting Information', notifyParty: 'Expert', actionLabel: 'Requested Expert Info', note: infoPrompt || 'Please respond with session notes in Expertise App.' }, 'Notified Expert & moved to Awaiting Information.')}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#BFEFDB] bg-[#ECFBF4] py-1.5 font-semibold text-[#173D35] cursor-pointer"
                >
                  <Send className="h-3 w-3" /> Ask Expert
                </button>
              </div>
            </div>

            {/* Evidence & Attachments */}
            <div className="rounded-xl border border-[#E6EFEB] bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-bold"><Paperclip className="h-3.5 w-3.5 text-[#0A8F6F]" /> Evidence & Attachments ({selected.evidence.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {selected.evidence.length === 0 ? (
                  <span className="text-slate-500">No evidence uploaded yet.</span>
                ) : (
                  selected.evidence.map((ev) => (
                    <span key={ev} className="rounded-lg bg-[#DDF8EC] px-2.5 py-1 text-[11px] font-semibold text-[#173D35]">{ev}</span>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <input
                  value={evidenceInput}
                  onChange={(e) => setEvidenceInput(e.target.value)}
                  placeholder="Add evidence filename (e.g., call_log_proof.pdf)"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                />
                <button
                  disabled={!evidenceInput.trim()}
                  onClick={() => {
                    patchDispute(selected.id, { addEvidence: evidenceInput.trim(), actionLabel: 'Attached Evidence', note: `Added ${evidenceInput.trim()}` }, 'Evidence attached.');
                    setEvidenceInput('');
                  }}
                  className="rounded-lg bg-emerald-800 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  Attach
                </button>
              </div>
            </div>

            {/* Refund Decision (Permission-Gated) */}
            {selected.refundRequested > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between font-bold text-amber-900">
                  <span>Refund Claim: ₹{selected.refundRequested.toLocaleString('en-IN')}</span>
                  <StatusBadge status={selected.refundStatus} />
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={!hasPermission('refund.approve') || selected.refundStatus === 'Processed'}
                    onClick={() => patchDispute(selected.id, { refundDecision: 'Approved', actionLabel: 'Approved Dispute Refund', note: `Approved ₹${selected.refundRequested} refund` }, 'Refund approved & synced.')}
                    className="flex-1 rounded-lg bg-emerald-800 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    Approve Refund
                  </button>
                  <button
                    disabled={!hasPermission('refund.approve') || selected.refundStatus === 'Rejected'}
                    onClick={() => patchDispute(selected.id, { refundDecision: 'Rejected', actionLabel: 'Rejected Dispute Refund', note: 'Refund claim rejected per policy' }, 'Refund rejected.')}
                    className="flex-1 rounded-lg bg-rose-600 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    Reject Refund
                  </button>
                </div>
                {!hasPermission('refund.approve') && (
                  <p className="text-[10px] text-amber-800">Requires Finance Admin or Super Admin (`refund.approve`) permission.</p>
                )}
              </div>
            )}

            {/* Notes, Investigation Findings & Resolution Decision */}
            <div className="space-y-2">
              <label className="font-bold block">Internal Admin Notes</label>
              <textarea rows={2} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white p-2.5" />

              <label className="font-bold block">Investigation Findings</label>
              <textarea rows={2} value={findingsDraft} onChange={(e) => setFindingsDraft(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white p-2.5" />

              <label className="font-bold block">Resolution Decision</label>
              <textarea rows={2} value={decisionDraft} onChange={(e) => setDecisionDraft(e.target.value)} placeholder="Record final resolution outcome..." className="w-full rounded-xl border border-slate-200 bg-white p-2.5" />

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => patchDispute(selected.id, { internalNotes: noteDraft, investigationFindings: findingsDraft, resolutionDecision: decisionDraft, status: 'Investigation', actionLabel: 'Saved Investigation', note: findingsDraft || 'Updated investigation notes' }, 'Saved investigation findings.')}
                  className="flex-1 rounded-xl border border-[#BFEFDB] bg-white py-2 font-semibold text-[#173D35] cursor-pointer"
                >
                  Save Findings
                </button>
                <button
                  disabled={!decisionDraft.trim()}
                  onClick={() => patchDispute(selected.id, { internalNotes: noteDraft, investigationFindings: findingsDraft, resolutionDecision: decisionDraft.trim(), status: 'Resolved', notifyParty: selected.raisedBy, actionLabel: 'Resolved & Closed Case', note: decisionDraft.trim() }, 'Case resolved & closed!')}
                  className="flex-1 rounded-xl bg-emerald-800 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  Resolve & Close Case
                </button>
              </div>
            </div>

            {/* Complete Investigation & Resolution History */}
            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <div className="font-bold">Case Timeline & Resolution History</div>
              {selected.history.map((h, i) => (
                <div key={i} className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2 border border-slate-100">
                  <div className="flex justify-between font-semibold">
                    <span>{h.action} ({h.status})</span>
                    <span className="text-[10px] text-slate-500">{h.date}</span>
                  </div>
                  <div className="text-[11px] text-slate-600">{h.actor}: {h.note}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Log New Dispute Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Log New Dispute Case" subtitle="Links directly to existing booking, customer, expert & payment records">
        <form onSubmit={handleCreateDispute} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold">Linked Booking *</label>
              <select value={newBookingId} onChange={(e) => setNewBookingId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                {bookings.map((b) => <option key={b.id} value={b.bookingId}>{b.bookingId} ({b.customerName})</option>)}
              </select>
            </div>
            <div>
              <label className="font-bold">Dispute Category</label>
              <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <option value="Customer Complaint">Customer Complaint</option>
                <option value="Expert Complaint">Expert Complaint</option>
                <option value="Payment Dispute">Payment Dispute</option>
                <option value="Service Quality">Service Quality</option>
                <option value="No-show Report">No-show Report</option>
                <option value="Refund Request">Refund Request</option>
              </select>
            </div>
            <div>
              <label className="font-bold">Raised By</label>
              <select value={newRaisedBy} onChange={(e) => setNewRaisedBy(e.target.value as 'Customer' | 'Expert')} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <option value="Customer">Customer</option>
                <option value="Expert">Expert</option>
              </select>
            </div>
            <div>
              <label className="font-bold">Priority</label>
              <select value={newPriority} onChange={(e) => setNewPriority(e.target.value as typeof newPriority)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="font-bold">Refund Amount Claimed (₹, optional)</label>
            <input type="number" min={0} value={newRefund} onChange={(e) => setNewRefund(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2" />
          </div>
          <div>
            <label className="font-bold">Dispute Description *</label>
            <textarea rows={3} required value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Describe the complaint, issue, or evidence..." className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold cursor-pointer">Cancel</button>
            <button type="submit" className="rounded-xl bg-emerald-800 px-4 py-2 font-semibold text-white cursor-pointer">Create Dispute</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
