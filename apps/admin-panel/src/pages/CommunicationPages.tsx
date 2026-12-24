import React, { useState } from 'react';
import { Bell, Megaphone, MessageSquare } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { apiRequest } from '../services/apiClient';
import type { SupportTicket } from '../types/admin';
import { PageHeader, StatusBadge, DataTable, type ColumnDef, Modal } from '../components/ui/AdminUI';

/* 06A-C. SUPPORT TICKETS / CUSTOMER COMPLAINTS / PROVIDER SUPPORT */
export function SupportOpsPage({ kind = 'All' }: { kind?: 'All' | SupportTicket['kind'] }) {
  const { tickets, setTickets, logActivity, addToast } = useAdmin();
  const [target, setTarget] = useState<SupportTicket | null>(null);
  const [note, setNote] = useState('');

  const filtered = kind === 'All' ? tickets : tickets.filter((t) => t.kind === kind);

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const replyText = note.trim() || target.internalNotes || 'Resolved by Chennai Support Desk.';
    apiRequest(`/api/v1/tickets/${target.ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'Resolved', reply: replyText }),
    }).catch(() => {});
    setTickets((prev) => prev.map((t) => (t.id === target.id ? { ...t, status: 'Resolved', internalNotes: replyText } : t)));
    logActivity('Resolved Support Ticket', target.ticketId, target.status, 'Resolved', replyText);
    addToast(`Ticket ${target.ticketId} resolved.`, 'success');
    setTarget(null);
    setNote('');
  };

  const columns: ColumnDef<SupportTicket>[] = [
    { key: 'id', header: 'Ticket / Booking', render: (r) => <div><span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">{r.ticketId}</span><div className="text-[11px] text-slate-500">{r.relatedBookingId || 'General'} • {r.createdAt}</div></div> },
    { key: 'subj', header: 'Issue & Requester', render: (r) => <div><div className="font-semibold">{r.subject}</div><div className="text-[11px] text-slate-500">{r.requester} • {r.category}</div></div> },
    { key: 'priority', header: 'Priority', render: (r) => <StatusBadge status={r.priority} /> },
    { key: 'assignee', header: 'Assigned Admin', render: (r) => <span>{r.assignedAdmin}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (r) =>
        r.status !== 'Resolved' && r.status !== 'Closed' ? (
          <button onClick={() => { setTarget(r); setNote(r.internalNotes); }} className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">
            <MessageSquare className="h-3 w-3" /> Resolve
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">Resolved</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={kind === 'All' ? 'Support Tickets' : kind === 'Customer Complaint' ? 'Customer Complaints' : 'Provider Support'}
        subtitle="Manage customer & provider issues, internal notes, and resolution history"
      />
      <DataTable data={filtered} columns={columns} searchPlaceholder="Search ticket ID, requester, booking..." searchText={(r) => `${r.ticketId} ${r.requester} ${r.subject} ${r.relatedBookingId || ''}`} />
      <Modal open={!!target} onClose={() => setTarget(null)} title={`Resolve ${target?.ticketId}`} subtitle={target?.subject}>
        <form onSubmit={handleResolve} className="space-y-3 text-xs">
          <textarea required rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal resolution notes..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3" />
          <button type="submit" className="w-full rounded-xl bg-emerald-800 py-2.5 font-semibold text-white cursor-pointer">Mark Resolved</button>
        </form>
      </Modal>
    </div>
  );
}

/* 06D & 06E. NOTIFICATIONS & BILINGUAL ENGLISH/TAMIL MESSAGE TEMPLATES */
export function MessageTemplatesPage({ notificationsView = false }: { notificationsView?: boolean }) {
  const { templates, setTemplates, addToast } = useAdmin();
  return (
    <div className="space-y-5">
      <PageHeader
        title={notificationsView ? 'Notifications' : 'Message Templates (English & தமிழ்)'}
        subtitle="Editable bilingual English & Tamil notification templates with configurable triggers"
        actions={
          <button onClick={() => addToast('Test bilingual notification triggered (Sample).', 'success')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
            <Bell className="h-3.5 w-3.5" /> Test Dispatch
          </button>
        }
      />
      <div className="space-y-4">
        {templates.map((tpl) => (
          <div key={tpl.id} className="admin-card p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-display text-sm font-bold">{tpl.name}</div>
                <div className="text-slate-500">Trigger: {tpl.trigger} • Channel: {tpl.channel}</div>
              </div>
              <button onClick={() => setTemplates((prev) => prev.map((x) => (x.id === tpl.id ? { ...x, active: !x.active } : x)))} className="cursor-pointer">
                <StatusBadge status={tpl.active ? 'Active' : 'Paused'} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">English Template</label>
                <textarea
                  rows={2}
                  value={tpl.englishBody}
                  onChange={(e) => setTemplates((prev) => prev.map((x) => (x.id === tpl.id ? { ...x, englishBody: e.target.value } : x)))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Tamil Template (தமிழ்)</label>
                <textarea
                  rows={2}
                  value={tpl.tamilBody}
                  onChange={(e) => setTemplates((prev) => prev.map((x) => (x.id === tpl.id ? { ...x, tamilBody: e.target.value } : x)))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* 06F. ANNOUNCEMENTS */
export function AnnouncementsPage() {
  const { announcements, setAnnouncements, addToast } = useAdmin();
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState<'All Users' | 'Customers' | 'Providers'>('All Users');

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setAnnouncements((prev) => [
      { id: `ann-${Date.now()}`, title: title.trim(), audience, targetCity: 'Chennai', body: 'Published from Admin Panel.', status: 'Published', date: '09 Dec 2026' },
      ...prev,
    ]);
    addToast('Announcement published to Chennai users.', 'success');
    setTitle('');
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Announcements" subtitle="Broadcast targeted city & role announcements" />
      <form onSubmit={handlePublish} className="admin-card p-4 flex flex-wrap gap-2 max-w-2xl text-xs">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Announcement title..." className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
        <select value={audience} onChange={(e) => setAudience(e.target.value as 'All Users' | 'Customers' | 'Providers')} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
          <option>All Users</option>
          <option>Customers</option>
          <option>Providers</option>
        </select>
        <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white cursor-pointer">
          <Megaphone className="h-3.5 w-3.5" /> Publish
        </button>
      </form>
      <div className="space-y-2.5">
        {announcements.map((a) => (
          <div key={a.id} className="admin-card p-4 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold">{a.title}</div>
              <div className="text-slate-500">{a.audience} • {a.targetCity} • {a.date}</div>
            </div>
            <StatusBadge status={a.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
