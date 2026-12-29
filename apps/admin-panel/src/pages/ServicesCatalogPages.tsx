import React, { useState, useMemo } from 'react';
import { Plus, ArrowUp, ArrowDown, CheckCircle2, XCircle, Pencil, Eye, EyeOff, Archive, RotateCcw, Trash2 } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { apiRequest } from '../services/apiClient';
import type { BookingModel, DeliveryMode, ExpertiseArea, PricingModel, ServiceListing } from '../types/admin';
import { PageHeader, StatusBadge, DataTable, DetailDrawer, type ColumnDef, Modal } from '../components/ui/AdminUI';

const ALL_PRICING_MODELS: PricingModel[] = ['Fixed', 'Hourly', 'Per-Session', 'Package', 'Starting Price', 'Custom Quotation'];
const ALL_BOOKING_MODELS: BookingModel[] = ['Scheduled Appointment', 'Instant Request', 'Quotation Request', 'Recurring Booking', 'Package Booking'];
const ALL_DELIVERY_MODES: DeliveryMode[] = ['Online', 'At Provider Location', 'At Customer Location'];

/* 03A. CATEGORIES */
export function CategoriesPage() {
  const { categories, setCategories, currentRole, logActivity, addToast } = useAdmin();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [req, setReq] = useState('Qualification Proof + Govt Photo ID');
  const [defaultPrice, setDefaultPrice] = useState('1500');
  const [commissionPct, setCommissionPct] = useState('12');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editCommission, setEditCommission] = useState('');
  const [editReq, setEditReq] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const priceNum = Math.max(0, Number(defaultPrice) || 1500);
    const commNum = Math.max(0, Number(commissionPct) || 12);
    const fallbackCat = {
      id: `cat-${Date.now()}`,
      name: name.trim(),
      description: desc.trim() || 'Configurable service category.',
      verificationRequirement: req.trim() || 'Qualification Proof + Govt Photo ID',
      commissionPct: commNum,
      defaultPrice: priceNum,
      order: categories.length + 1,
      active: true,
    };
    const created = await apiRequest<typeof fallbackCat>('/api/v1/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: fallbackCat.name,
        description: fallbackCat.description,
        verificationRequirement: fallbackCat.verificationRequirement,
        commissionPct: commNum,
        defaultPrice: priceNum,
        actor: 'Kavya Sharma',
        role: currentRole,
      }),
    }).catch(() => fallbackCat);

    setCategories((prev) => [...prev, { ...fallbackCat, ...created, defaultPrice: Number(created.defaultPrice ?? priceNum) }]);
    logActivity('Created Category', created.name, 'None', `₹${priceNum} • ${commNum}% comm`, 'Added category with default service price');
    addToast(`Added category "${name.trim()}" (₹${priceNum.toLocaleString('en-IN')}) — synced to Expertise App.`, 'success');
    setName('');
    setDesc('');
    setDefaultPrice('1500');
    setCommissionPct('12');
  };

  const startEdit = (c: (typeof categories)[number]) => {
    setEditingId(c.id);
    setEditPrice(String(c.defaultPrice ?? 1500));
    setEditCommission(String(c.commissionPct ?? 12));
    setEditReq(c.verificationRequirement || '');
  };

  const saveEdit = async (c: (typeof categories)[number]) => {
    const nextPrice = Math.max(0, Number(editPrice) || 0);
    const nextComm = Math.max(0, Number(editCommission) || 0);
    const nextReq = editReq.trim() || c.verificationRequirement;
    setCategories((prev) =>
      prev.map((x) => (x.id === c.id ? { ...x, defaultPrice: nextPrice, commissionPct: nextComm, verificationRequirement: nextReq } : x))
    );
    await apiRequest(`/api/v1/categories/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        defaultPrice: nextPrice,
        commissionPct: nextComm,
        verificationRequirement: nextReq,
        actor: 'Kavya Sharma',
        role: currentRole,
        reason: 'Updated default service price & commission',
      }),
    }).catch(() => {});
    logActivity('Updated Category Pricing', c.name, `₹${c.defaultPrice ?? 1500} (${c.commissionPct}%)`, `₹${nextPrice} (${nextComm}%)`, 'Admin category price update');
    addToast(`Updated "${c.name}" default service price to ₹${nextPrice.toLocaleString('en-IN')}.`, 'success');
    setEditingId(null);
  };

  const toggleActive = async (c: (typeof categories)[number]) => {
    const nextActive = !c.active;
    setCategories((prev) => prev.map((x) => (x.id === c.id ? { ...x, active: nextActive } : x)));
    apiRequest(`/api/v1/categories/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: nextActive, actor: 'Kavya Sharma', role: currentRole, reason: nextActive ? 'Activated category' : 'Deactivated category' }),
    }).catch(() => {});
    addToast(`${nextActive ? 'Activated' : 'Deactivated'} "${c.name}".`, 'info');
  };

  const move = (idx: number, dir: -1 | 1) => {
    const t = idx + dir;
    if (t < 0 || t >= categories.length) return;
    const copy = [...categories];
    [copy[idx], copy[t]] = [copy[t], copy[idx]];
    const reordered = copy.map((c, i) => ({ ...c, order: i + 1 }));
    setCategories(reordered);
    [reordered[idx], reordered[t]].forEach((item) => {
      apiRequest(`/api/v1/categories/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ order: item.order, actor: 'Kavya Sharma', role: currentRole, reason: 'Reordered categories' }),
      }).catch(() => {});
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Categories & Default Service Pricing" subtitle="Dynamic marketplace hierarchy & default service prices shown to experts during registration" />
      <form onSubmit={handleAdd} className="admin-card p-4 grid grid-cols-1 gap-2 sm:grid-cols-6 text-xs">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New Category Name" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
        <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Short description" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
        <input value={req} onChange={(e) => setReq(e.target.value)} placeholder="Verification requirement" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
        <input type="number" min={0} value={defaultPrice} onChange={(e) => setDefaultPrice(e.target.value)} placeholder="Service Price (₹)" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
        <input type="number" min={0} max={50} value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} placeholder="Commission %" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
        <button type="submit" className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white cursor-pointer">+ Add Category</button>
      </form>
      <div className="space-y-2.5">
        {categories.map((c, idx) => {
          const basePrice = c.defaultPrice ?? 1500;
          const customerEst = Math.round(basePrice * (1 + (c.commissionPct || 0) / 100));
          const isEditing = editingId === c.id;
          return (
            <div key={c.id} className="admin-card p-4 flex flex-col gap-3 text-xs">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    <span>#{c.order} {c.name}</span>
                    <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      Service Price: ₹{basePrice.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      ({c.commissionPct}% comm • Customer: ₹{customerEst.toLocaleString('en-IN')})
                    </span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{c.description}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Verification rule: <strong>{c.verificationRequirement}</strong></div>
                </div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={c.active ? 'Active' : 'Inactive'} />
                  <button onClick={() => (isEditing ? setEditingId(null) : startEdit(c))} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold cursor-pointer inline-flex items-center gap-1">
                    <Pencil className="h-3 w-3" /> {isEditing ? 'Cancel' : 'Edit Price'}
                  </button>
                  <button onClick={() => move(idx, -1)} className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 cursor-pointer"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button onClick={() => move(idx, 1)} className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 cursor-pointer"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button onClick={() => toggleActive(c)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold cursor-pointer">
                    {c.active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
              {isEditing && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4 border-t border-slate-200 dark:border-slate-700 pt-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Default Service Price (₹)</label>
                    <input type="number" min={0} value={editPrice} onChange={(e) => setEditPrice(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Commission %</label>
                    <input type="number" min={0} max={50} value={editCommission} onChange={(e) => setEditCommission(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Verification Requirement</label>
                    <input value={editReq} onChange={(e) => setEditReq(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5" />
                  </div>
                  <div className="flex items-end">
                    <button type="button" onClick={() => saveEdit(c)} className="w-full rounded-lg bg-emerald-800 px-3 py-1.5 font-semibold text-white cursor-pointer">
                      Save Changes
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* 03B. AREAS OF EXPERTISE (GENERIC & MANUAL) */
export function AreasOfExpertisePage() {
  const { expertiseAreas, setExpertiseAreas, categories, setCategories, providers, services, bookings, currentRole, logActivity, addToast } = useAdmin();

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive' | 'Archived'>('All');
  const [visFilter, setVisFilter] = useState<'All' | 'Visible' | 'Hidden'>('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpertiseArea | null>(null);
  const [detailTarget, setDetailTarget] = useState<ExpertiseArea | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parentCat, setParentCat] = useState(categories[0]?.name || 'General');
  const [createNewCat, setCreateNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [iconOrImage, setIconOrImage] = useState('');
  const [displayOrder, setDisplayOrder] = useState('1');
  const [qualificationField, setQualificationField] = useState('Relevant Qualification / Proof');
  const [active, setActive] = useState(true);
  const [customerVisible, setCustomerVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  const sorted = useMemo(
    () => [...expertiseAreas].sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999)),
    [expertiseAreas]
  );

  const filtered = useMemo(() => {
    return sorted.filter((ea) => {
      if (categoryFilter !== 'All' && ea.categoryName !== categoryFilter) return false;
      if (statusFilter === 'Archived' && !ea.archived) return false;
      if (statusFilter === 'Active' && (!ea.active || ea.archived)) return false;
      if (statusFilter === 'Inactive' && (ea.active || ea.archived)) return false;
      const isVis = ea.customerVisible !== false;
      if (visFilter === 'Visible' && !isVis) return false;
      if (visFilter === 'Hidden' && isVis) return false;
      return true;
    });
  }, [sorted, categoryFilter, statusFilter, visFilter]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setParentCat(categories[0]?.name || 'General');
    setCreateNewCat(false);
    setNewCatName('');
    setIconOrImage('');
    setDisplayOrder(String(expertiseAreas.length + 1));
    setQualificationField('Relevant Qualification / Proof');
    setActive(true);
    setCustomerVisible(true);
    setFormOpen(true);
  };

  const openEditModal = (ea: ExpertiseArea) => {
    setEditing(ea);
    setName(ea.name);
    setDescription(ea.description || '');
    setParentCat(ea.categoryName || categories[0]?.name || 'General');
    setCreateNewCat(false);
    setNewCatName('');
    setIconOrImage(ea.iconOrImage || '');
    setDisplayOrder(String(ea.displayOrder ?? 1));
    setQualificationField(ea.qualificationField || '');
    setActive(ea.active);
    setCustomerVisible(ea.customerVisible !== false);
    setFormOpen(true);
  };

  const handleIconFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setIconOrImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      addToast('Expertise Name is required.', 'error');
      return;
    }
    const resolvedCategory = createNewCat && newCatName.trim() ? newCatName.trim() : parentCat;

    // Duplicate validation (same name in same category among non-archived entries)
    const dup = expertiseAreas.find(
      (ea) =>
        ea.id !== editing?.id &&
        !ea.archived &&
        ea.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        ea.categoryName.toLowerCase() === resolvedCategory.toLowerCase()
    );
    if (dup) {
      addToast(`Expertise "${trimmedName}" already exists under "${resolvedCategory}".`, 'error');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const updated = await apiRequest<ExpertiseArea>(`/api/v1/expertise/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: trimmedName,
            description: description.trim(),
            categoryName: resolvedCategory,
            iconOrImage: iconOrImage.trim(),
            displayOrder: Number(displayOrder) || editing.displayOrder || 1,
            qualificationField: qualificationField.trim(),
            active,
            customerVisible,
            actor: 'Kavya Sharma',
            role: currentRole,
          }),
        }).catch(() => ({
          ...editing,
          name: trimmedName,
          description: description.trim(),
          categoryName: resolvedCategory,
          iconOrImage: iconOrImage.trim(),
          displayOrder: Number(displayOrder) || 1,
          qualificationField: qualificationField.trim(),
          active,
          customerVisible,
        }));
        setExpertiseAreas((prev) => prev.map((x) => (x.id === editing.id ? { ...x, ...updated } : x)));
        logActivity('Updated Expertise', `${editing.id} (${trimmedName})`, editing.name, trimmedName, 'Manual expertise edit');
        addToast(`Updated expertise "${trimmedName}" (existing associations preserved).`, 'success');
      } else {
        const created = await apiRequest<ExpertiseArea>('/api/v1/expertise', {
          method: 'POST',
          body: JSON.stringify({
            name: trimmedName,
            description: description.trim(),
            categoryName: resolvedCategory,
            newCategoryName: createNewCat ? newCatName.trim() : undefined,
            iconOrImage: iconOrImage.trim(),
            displayOrder: Number(displayOrder) || expertiseAreas.length + 1,
            qualificationField: qualificationField.trim(),
            active,
            customerVisible,
            actor: 'Kavya Sharma',
            role: currentRole,
          }),
        }).catch(() => ({
          id: `exp-${Date.now().toString(36)}`,
          name: trimmedName,
          description: description.trim(),
          categoryName: resolvedCategory,
          iconOrImage: iconOrImage.trim(),
          displayOrder: Number(displayOrder) || expertiseAreas.length + 1,
          qualificationField: qualificationField.trim(),
          active,
          customerVisible,
          archived: false,
          createdAt: '10 Dec 2026',
        }));

        if (createNewCat && newCatName.trim() && !categories.some((c) => c.name.toLowerCase() === newCatName.trim().toLowerCase())) {
          setCategories((prev) => [
            ...prev,
            {
              id: `cat-${Date.now().toString(36)}`,
              name: newCatName.trim(),
              description: description.trim() || `Configurable category: ${newCatName.trim()}`,
              verificationRequirement: qualificationField.trim() || 'Govt Photo ID + Qualification',
              commissionPct: 12,
              defaultPrice: 1500,
              order: prev.length + 1,
              active: true,
            },
          ]);
        }
        setExpertiseAreas((prev) => [...prev, created]);
        logActivity('Created Expertise', `${created.id} (${created.name})`, 'None', `${resolvedCategory} • ${active ? 'Active' : 'Inactive'}`, description.trim() || 'Manual creation');
        addToast(`Created "${trimmedName}" (ID: ${created.id}) — now synced to Expertise & Customer Apps.`, 'success');
      }
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const patchField = async (ea: ExpertiseArea, patch: Partial<ExpertiseArea>, label: string) => {
    setExpertiseAreas((prev) => prev.map((x) => (x.id === ea.id ? { ...x, ...patch } : x)));
    apiRequest(`/api/v1/expertise/${ea.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...patch, actor: 'Kavya Sharma', role: currentRole, reason: label }),
    }).catch(() => {});
    logActivity(label, `${ea.id} (${ea.name})`, '-', JSON.stringify(patch), label);
    addToast(`${label}: ${ea.name}`, 'info');
  };

  const moveOrder = (ea: ExpertiseArea, delta: -1 | 1) => {
    const nextOrder = Math.max(1, (ea.displayOrder ?? 1) + delta);
    patchField(ea, { displayOrder: nextOrder }, `Changed display order to #${nextOrder}`);
  };

  const handleSafeDelete = async (ea: ExpertiseArea) => {
    const linkedExperts = providers.filter((p) => p.expertiseArea === ea.name).length;
    const linkedServices = services.filter((s) => s.expertiseArea === ea.name).length;
    const linkedBookings = bookings.filter((b) => b.category === ea.categoryName && services.some((s) => s.name === b.serviceName && s.expertiseArea === ea.name)).length;
    if (linkedExperts > 0 || linkedServices > 0 || linkedBookings > 0) {
      addToast(
        `Cannot permanently delete "${ea.name}" — linked to ${linkedExperts} expert(s) and ${linkedServices} service(s). Archive or deactivate it instead.`,
        'error'
      );
      return;
    }
    try {
      await apiRequest(`/api/v1/expertise/${ea.id}`, { method: 'DELETE' });
      setExpertiseAreas((prev) => prev.filter((x) => x.id !== ea.id));
      logActivity('Deleted Unused Expertise', `${ea.id} (${ea.name})`, 'Active', 'Deleted', 'No linked records');
      addToast(`Deleted unused expertise "${ea.name}".`, 'info');
    } catch {
      addToast(`"${ea.name}" has linked records in backend. Archive it instead.`, 'error');
    }
  };

  const columns: ColumnDef<ExpertiseArea>[] = [
    {
      key: 'order',
      header: 'Order',
      sortValue: (r) => r.displayOrder ?? 999,
      render: (r) => (
        <div className="flex items-center gap-1">
          <span className="font-mono font-bold text-slate-600 dark:text-slate-300">#{r.displayOrder ?? 1}</span>
          <button onClick={() => moveOrder(r, -1)} className="rounded border border-slate-200 dark:border-slate-700 p-0.5 cursor-pointer" title="Move Up"><ArrowUp className="h-3 w-3" /></button>
          <button onClick={() => moveOrder(r, 1)} className="rounded border border-slate-200 dark:border-slate-700 p-0.5 cursor-pointer" title="Move Down"><ArrowDown className="h-3 w-3" /></button>
        </div>
      ),
    },
    {
      key: 'name',
      header: 'Expertise & Unique ID',
      sortValue: (r) => r.name,
      render: (r) => (
        <div className="flex items-center gap-2.5">
          {r.iconOrImage && (r.iconOrImage.startsWith('data:image') || r.iconOrImage.startsWith('http')) ? (
            <img src={r.iconOrImage} alt={r.name} className="h-8 w-8 rounded-lg border border-emerald-200 object-cover shrink-0" />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-800 border border-emerald-200">
              {r.iconOrImage ? r.iconOrImage.slice(0, 2) : r.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div className="font-semibold">{r.name}</div>
            <div className="text-[10px] font-mono text-slate-500">{r.id} • {r.categoryName}</div>
            {r.description && <div className="text-[11px] text-slate-500 line-clamp-1">{r.description}</div>}
          </div>
        </div>
      ),
    },
    {
      key: 'links',
      header: 'Associated',
      render: (r) => {
        const expCount = providers.filter((p) => p.expertiseArea === r.name).length;
        const srvCount = services.filter((s) => s.expertiseArea === r.name).length;
        return (
          <div className="text-[11px]">
            <div className="font-semibold">{expCount} Expert(s)</div>
            <div className="text-slate-500">{srvCount} Service(s)</div>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.archived ? 'Archived' : r.active ? 'Active' : 'Inactive'} />,
    },
    {
      key: 'vis',
      header: 'Customer App',
      render: (r) => (
        <button
          disabled={r.archived}
          onClick={() => patchField(r, { customerVisible: r.customerVisible === false }, r.customerVisible === false ? 'Made Visible in Customer App' : 'Hidden from Customer App')}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
            r.customerVisible !== false && !r.archived
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          {r.customerVisible !== false && !r.archived ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
          {r.customerVisible !== false && !r.archived ? 'Visible' : 'Hidden'}
        </button>
      ),
    },
    {
      key: 'actions',
      header: 'Manage',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => setDetailTarget(r)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold cursor-pointer" title="View Details">
            Details
          </button>
          <button onClick={() => openEditModal(r)} className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 cursor-pointer" title="Edit Expertise">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {!r.archived && (
            <button
              onClick={() => patchField(r, { active: !r.active }, r.active ? 'Deactivated Expertise' : 'Activated Expertise')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold cursor-pointer"
            >
              {r.active ? 'Deactivate' : 'Activate'}
            </button>
          )}
          <button
            onClick={() => patchField(r, { archived: !r.archived, active: r.archived ? true : false, customerVisible: r.archived ? true : false }, r.archived ? 'Restored Expertise' : 'Archived Expertise')}
            className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-800 cursor-pointer"
            title={r.archived ? 'Restore from Archive' : 'Archive Safely'}
          >
            {r.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={() => handleSafeDelete(r)}
            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 cursor-pointer"
            title="Delete (blocked if associated)"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const detailExperts = detailTarget ? providers.filter((p) => p.expertiseArea === detailTarget.name) : [];
  const detailServices = detailTarget ? services.filter((s) => s.expertiseArea === detailTarget.name) : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Areas of Expertise"
        subtitle="Generic & manual expertise management — add any area of expertise dynamically without code changes"
        actions={
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Add New Expertise
          </button>
        }
      />

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search by expertise name, ID, category, or description..."
        searchText={(r) => `${r.id} ${r.name} ${r.categoryName} ${r.description || ''}`}
        extraControls={
          <div className="flex flex-wrap items-center gap-2">
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              <option value="All">All Categories</option>
              {Array.from(new Set([...categories.map((c) => c.name), ...expertiseAreas.map((e) => e.categoryName)])).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Archived">Archived</option>
            </select>
            <select value={visFilter} onChange={(e) => setVisFilter(e.target.value as typeof visFilter)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">
              <option value="All">All Visibility</option>
              <option value="Visible">Visible in Customer App</option>
              <option value="Hidden">Hidden from Customer App</option>
            </select>
          </div>
        }
      />

      {/* Manual Add / Edit Expertise Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Expertise (${editing.id})` : 'Add New Expertise (Manual)'}
        subtitle="Enter any custom expertise name and settings — synced dynamically to Expertise App & Customer App"
      >
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="font-bold">Expertise Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter any expertise name manually (e.g., Solar Rooftop Auditing, Vastu Architecture, Music Production...)"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
            />
          </div>

          <div>
            <label className="font-bold">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what experts in this area offer..."
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold">Parent Category</label>
              <button
                type="button"
                onClick={() => setCreateNewCat((v) => !v)}
                className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                {createNewCat ? 'Select Existing Category' : '+ Create New Category'}
              </button>
            </div>
            {createNewCat ? (
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Type new parent category name..."
                className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 dark:bg-slate-900 px-3 py-2"
              />
            ) : (
              <select
                value={parentCat}
                onChange={(e) => setParentCat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              >
                {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                <option value="General">General (Uncategorised)</option>
              </select>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold">Display Order</label>
              <input
                type="number"
                min={1}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold">Qualification Field (Optional)</label>
              <input
                value={qualificationField}
                onChange={(e) => setQualificationField(e.target.value)}
                placeholder="e.g., Portfolio / Certificate"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold">Optional Icon / Image URL</label>
              <input
                value={iconOrImage}
                onChange={(e) => setIconOrImage(e.target.value)}
                placeholder="URL or short icon text"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold">Or Upload Icon Image</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleIconFile}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-[11px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 cursor-pointer">
              <span className="font-semibold">Status: {active ? 'Active' : 'Inactive'}</span>
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-emerald-700" />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 cursor-pointer">
              <span className="font-semibold">Customer App: {customerVisible ? 'Visible' : 'Hidden'}</span>
              <input type="checkbox" checked={customerVisible} onChange={(e) => setCustomerVisible(e.target.checked)} className="accent-emerald-700" />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving || !name.trim()} className="rounded-xl bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Expertise'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Expertise Detail Drawer with Associated Experts & Services */}
      <DetailDrawer
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.name || ''}
        subtitle={detailTarget ? `ID: ${detailTarget.id} • Category: ${detailTarget.categoryName}` : ''}
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <div><div className="text-slate-500">Unique DB ID</div><div className="font-mono font-bold">{detailTarget.id}</div></div>
              <div><div className="text-slate-500">Display Order</div><div className="font-bold">#{detailTarget.displayOrder ?? 1}</div></div>
              <div><div className="text-slate-500">Status</div><StatusBadge status={detailTarget.archived ? 'Archived' : detailTarget.active ? 'Active' : 'Inactive'} /></div>
              <div><div className="text-slate-500">Customer Visibility</div><StatusBadge status={detailTarget.customerVisible !== false && !detailTarget.archived ? 'Active' : 'Inactive'} /></div>
              <div className="col-span-2"><div className="text-slate-500">Description</div><div>{detailTarget.description || 'No description provided.'}</div></div>
            </div>

            <div>
              <div className="font-bold mb-2">Associated Experts ({detailExperts.length})</div>
              {detailExperts.length === 0 ? (
                <p className="text-slate-500">No experts associated yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {detailExperts.map((p) => (
                    <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 flex items-center justify-between">
                      <div><div className="font-semibold">{p.name}</div><div className="text-[11px] text-slate-500">{p.code} • {p.qualifications}</div></div>
                      <StatusBadge status={p.verificationStatus} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="font-bold mb-2">Associated Services ({detailServices.length})</div>
              {detailServices.length === 0 ? (
                <p className="text-slate-500">No services associated yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {detailServices.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 flex items-center justify-between">
                      <div><div className="font-semibold">{s.name}</div><div className="text-[11px] text-slate-500">{s.code} • ₹{s.customerPrice}</div></div>
                      <StatusBadge status={s.approvalStatus} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

/* 03C. SERVICE LISTINGS */
export function ServiceListingsPage() {
  const { services, setServices, categories, providers, addToast } = useAdmin();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: categories[0]?.name || 'Legal Services',
    expertiseArea: 'Property & Rental Agreements',
    providerId: providers[0]?.id || '',
    pricingModel: 'Fixed' as PricingModel,
    providerPrice: '2000',
    durationMins: '45',
    bookingModels: ['Scheduled Appointment'] as BookingModel[],
    deliveryModes: ['Online'] as DeliveryMode[],
  });

  const toggleItem = <T,>(arr: T[], val: T) => (arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const prov = providers.find((p) => p.id === form.providerId) || providers[0];
    if (!form.name.trim() || !prov) return;
    const base = Number(form.providerPrice) || 1000;
    const comm = 14;
    const item: ServiceListing = {
      id: `srv-${Date.now()}`,
      code: `SRV-CHN-${Math.floor(310 + Math.random() * 680)}`,
      name: form.name.trim(),
      description: form.description || 'Professional advisory service.',
      category: form.category,
      expertiseArea: form.expertiseArea,
      providerId: prov.id,
      providerName: prov.name,
      pricingModel: form.pricingModel,
      providerPrice: base,
      sessionCount: form.pricingModel === 'Package' ? 3 : 1,
      durationMins: Number(form.durationMins) || 45,
      travelCharge: form.deliveryModes.includes('At Customer Location') ? 150 : 0,
      commissionPct: comm,
      customerPrice: Math.round(base * (1 + comm / 100)),
      bookingModels: form.bookingModels.length ? form.bookingModels : ['Scheduled Appointment'],
      deliveryModes: form.deliveryModes.length ? form.deliveryModes : ['Online'],
      cancellationPolicy: 'Free cancellation up to 12 hours prior',
      locations: prov.serviceableLocalities,
      approvalStatus: 'Pending',
      published: false,
    };
    setServices((prev) => [item, ...prev]);
    addToast(`Service "${item.name}" created (Pending Approval).`, 'success');
    setModalOpen(false);
  };

  const columns: ColumnDef<ServiceListing>[] = [
    { key: 'name', header: 'Service & Provider', render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-[11px] text-slate-500">{r.code} • {r.category} • {r.providerName}</div></div> },
    { key: 'pricing', header: 'Pricing Model', render: (r) => <div><StatusBadge status={r.pricingModel} tone="slate" /><div className="text-[11px] mt-1">Provider ₹{r.providerPrice} → Customer <strong>₹{r.customerPrice}</strong></div></div> },
    { key: 'models', header: 'Booking Models (Separate)', render: (r) => <div className="flex flex-wrap gap-1">{r.bookingModels.map((m) => <StatusBadge key={m} status={m} tone="blue" />)}</div> },
    { key: 'modes', header: 'Delivery Modes (Separate)', render: (r) => <div className="flex flex-wrap gap-1">{r.deliveryModes.map((m) => <StatusBadge key={m} status={m} tone="green" />)}</div> },
    { key: 'status', header: 'Approval / Live', render: (r) => <div className="flex flex-col gap-1"><StatusBadge status={r.approvalStatus} /><StatusBadge status={r.published ? 'Published' : 'Unpublished'} /></div> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Service Listings"
        subtitle="Services support multiple independent combinations of Pricing Model, Booking Model, and Delivery Mode"
        actions={
          <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> Create Service
          </button>
        }
      />
      <DataTable data={services} columns={columns} searchPlaceholder="Search service, provider, category..." searchText={(r) => `${r.name} ${r.providerName} ${r.category} ${r.pricingModel}`} />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Service Offering" maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <input required placeholder="Service Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          <div className="grid grid-cols-2 gap-3">
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
              {categories.map((c) => <option key={c.id}>{c.name}</option>)}
            </select>
            <select value={form.providerId} onChange={(e) => setForm({ ...form, providerId: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
              {providers.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.verificationStatus})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <select value={form.pricingModel} onChange={(e) => setForm({ ...form, pricingModel: e.target.value as PricingModel })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
              {ALL_PRICING_MODELS.map((m) => <option key={m}>{m}</option>)}
            </select>
            <input type="number" placeholder="Provider Price ₹" value={form.providerPrice} onChange={(e) => setForm({ ...form, providerPrice: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
            <input type="number" placeholder="Duration mins" value={form.durationMins} onChange={(e) => setForm({ ...form, durationMins: e.target.value })} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
          </div>
          <div>
            <div className="font-semibold mb-1">Booking Models (Select one or more)</div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_BOOKING_MODELS.map((bm) => (
                <button type="button" key={bm} onClick={() => setForm({ ...form, bookingModels: toggleItem(form.bookingModels, bm) })} className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${form.bookingModels.includes(bm) ? 'bg-emerald-800 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {bm}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="font-semibold mb-1">Delivery Modes (Separate from Booking Model)</div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_DELIVERY_MODES.map((dm) => (
                <button type="button" key={dm} onClick={() => setForm({ ...form, deliveryModes: toggleItem(form.deliveryModes, dm) })} className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${form.deliveryModes.includes(dm) ? 'bg-emerald-800 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {dm}
                </button>
              ))}
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl bg-emerald-800 py-2.5 font-semibold text-white cursor-pointer">Save Service (Pending Approval)</button>
        </form>
      </Modal>
    </div>
  );
}

/* 03D. SERVICE APPROVAL */
export function ServiceApprovalPage() {
  const { services, approveService, hasPermission } = useAdmin();
  const [target, setTarget] = useState<ServiceListing | null>(null);
  const [reason, setReason] = useState('');

  const columns: ColumnDef<ServiceListing>[] = [
    { key: 'name', header: 'Service', render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-[11px] text-slate-500">{r.providerName} • {r.pricingModel} ₹{r.customerPrice}</div></div> },
    { key: 'models', header: 'Booking / Delivery', render: (r) => <span className="text-[11px]">{r.bookingModels.join(', ')} | {r.deliveryModes.join(', ')}</span> },
    { key: 'status', header: 'Approval', render: (r) => <StatusBadge status={r.approvalStatus} /> },
    {
      key: 'actions',
      header: 'Review',
      align: 'right',
      render: (r) => (
        <button disabled={!hasPermission('service.approve')} onClick={() => { setTarget(r); setReason(''); }} className="rounded-lg bg-emerald-800 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer">
          Review
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Service Approval" subtitle="Only eligible Approved & Active providers can have services published (enforced on approval)" />
      <DataTable data={services} columns={columns} searchPlaceholder="Search services..." searchText={(r) => `${r.name} ${r.providerName}`} />
      <Modal open={!!target} onClose={() => setTarget(null)} title={`Review Service: ${target?.name}`}>
        {target && (
          <div className="space-y-3 text-xs">
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Mandatory approval/rejection reason..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3" />
            <div className="flex gap-2">
              <button disabled={!reason.trim()} onClick={() => { approveService(target.id, 'Approved', reason.trim()); setTarget(null); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-800 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Publish
              </button>
              <button disabled={!reason.trim()} onClick={() => { approveService(target.id, 'Rejected', reason.trim()); setTarget(null); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-rose-600 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* 03E, 03F, 03G. PRICING & PACKAGES / BOOKING & DELIVERY MODELS / AVAILABILITY */
export function PricingPackagesPage() {
  const { services } = useAdmin();
  return (
    <div className="space-y-5">
      <PageHeader title="Pricing & Packages" subtitle="Transparent breakdown: Provider Price, Travel Charge, Commission %, and Customer-Facing Price" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {services.map((s) => (
          <div key={s.id} className="admin-card p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="font-bold">{s.name}</span>
              <StatusBadge status={s.pricingModel} tone="green" />
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-300 pt-1">
              <div>Provider Price: <strong>₹{s.providerPrice}</strong></div>
              <div>Sessions: <strong>{s.sessionCount} × {s.durationMins}m</strong></div>
              <div>Travel Charge: <strong>₹{s.travelCharge}</strong></div>
              <div>Commission ({s.commissionPct}%): <strong>₹{s.customerPrice - s.providerPrice}</strong></div>
            </div>
            <div className="border-t border-slate-100 dark:border-slate-800 pt-2 font-bold text-emerald-800 dark:text-emerald-300">
              Customer-Facing Price: ₹{s.customerPrice}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BookingDeliveryModelsPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Booking & Delivery Models" subtitle="Booking Model and Delivery Mode are independent configurable fields — services can combine multiple options" />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="admin-card p-5 space-y-2.5 text-xs">
          <div className="font-display text-sm font-bold">Supported Booking Models</div>
          {ALL_BOOKING_MODELS.map((m) => (
            <div key={m} className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
              <span className="font-semibold">{m}</span>
              <StatusBadge status="Enabled" tone="green" />
            </div>
          ))}
        </div>
        <div className="admin-card p-5 space-y-2.5 text-xs">
          <div className="font-display text-sm font-bold">Supported Delivery Modes</div>
          {ALL_DELIVERY_MODES.map((m) => (
            <div key={m} className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
              <span className="font-semibold">{m}</span>
              <StatusBadge status="Enabled" tone="blue" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AvailabilityManagementPage() {
  const { providers } = useAdmin();
  return (
    <div className="space-y-5">
      <PageHeader title="Availability Management" subtitle="Working days, hours, slot durations, and blocked dates per provider" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {providers.map((p) => (
          <div key={p.id} className="admin-card p-4 text-xs space-y-1">
            <div className="flex justify-between font-bold">
              <span>{p.name}</span>
              <StatusBadge status={p.accountStatus} />
            </div>
            <div className="text-slate-500">{p.availability.workingDays} • {p.availability.hours} ({p.availability.slotMins} min slots)</div>
            <div className="text-slate-500">Blocked Dates / Holidays: {p.availability.blockedDates}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
