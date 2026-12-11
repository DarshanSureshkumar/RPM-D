import { useState, useMemo, useEffect } from 'react';
import { Eye, CheckCircle2, AlertTriangle, XCircle, Star, ShieldAlert, FileText, Image as ImageIcon, GraduationCap, ExternalLink, Download } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import type { Customer, Provider, VerificationDocumentItem } from '../types/admin';
import { PageHeader, StatusBadge, DataTable, type ColumnDef, DetailDrawer, Modal } from '../components/ui/AdminUI';

function isPdfDataUrl(doc: VerificationDocumentItem): boolean {
  return doc.previewUrl.startsWith('data:application/pdf') || doc.mimeType === 'application/pdf';
}

function dataUrlToBlobUrl(dataUrl: string): string | null {
  try {
    const [header, base64] = dataUrl.split(',');
    if (!base64) return null;
    const mimeMatch = header.match(/data:([^;]+);base64/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/pdf';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  } catch {
    return null;
  }
}

function buildFallbackPreview(title: string, subtitle: string, badge: string, isPhoto = false): string {
  const safeTitle = title.replace(/[<>&'"]/g, '');
  const safeSub = subtitle.replace(/[<>&'"]/g, '');
  const safeBadge = badge.replace(/[<>&'"]/g, '');
  const svg = isPhoto
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="300" viewBox="0 0 420 300"><rect width="420" height="300" rx="18" fill="#ECFDF5"/><circle cx="210" cy="112" r="54" fill="#1B5E3A"/><circle cx="210" cy="96" r="22" fill="#ECFDF5"/><path d="M168 156 C176 130 244 130 252 156" fill="#ECFDF5"/><rect x="135" y="182" width="150" height="24" rx="12" fill="#0F3D24"/><text x="210" y="198" text-anchor="middle" fill="#FFFFFF" font-family="Arial,sans-serif" font-size="11" font-weight="bold">${safeBadge}</text><text x="210" y="232" text-anchor="middle" fill="#0F172A" font-family="Arial,sans-serif" font-size="15" font-weight="bold">${safeTitle}</text><text x="210" y="254" text-anchor="middle" fill="#475569" font-family="Arial,sans-serif" font-size="11">${safeSub}</text></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320"><rect width="480" height="320" rx="16" fill="#FFFFFF" stroke="#1B5E3A" stroke-width="4"/><rect x="0" y="0" width="480" height="58" rx="14" fill="#1B5E3A"/><text x="24" y="36" fill="#FFFFFF" font-family="Arial,sans-serif" font-size="16" font-weight="bold">${safeTitle}</text><rect x="355" y="16" width="102" height="26" rx="13" fill="#DCFCE7"/><text x="406" y="33" text-anchor="middle" fill="#166534" font-family="Arial,sans-serif" font-size="11" font-weight="bold">${safeBadge}</text><text x="24" y="96" fill="#0F172A" font-family="Arial,sans-serif" font-size="14" font-weight="bold">${safeSub}</text><rect x="24" y="120" width="432" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="146" width="360" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="172" width="390" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="218" width="180" height="62" rx="10" fill="#F0FDF4" stroke="#86EFAC"/><text x="38" y="244" fill="#166534" font-family="Arial,sans-serif" font-size="11" font-weight="bold">RPM DSCHEDULING KYC</text><text x="38" y="264" fill="#475569" font-family="Arial,sans-serif" font-size="10">Admin Verification Copy</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getProviderVerificationDocs(p: Provider): VerificationDocumentItem[] {
  if (p.verificationDocuments && p.verificationDocuments.length > 0) return p.verificationDocuments;
  const photoUrl = p.profilePhotoUrl || buildFallbackPreview(p.name, `${p.category} • ${p.city}`, 'LIVE PHOTO', true);
  return [
    {
      id: `${p.id}-photo`,
      label: 'Verification Profile Photo',
      fileName: `${p.code.toLowerCase()}_photo.jpg`,
      kind: 'photo',
      previewUrl: photoUrl,
      uploadedAt: '10 Dec 2026',
    },
    ...(p.documentsSubmitted.length > 0 ? p.documentsSubmitted : ['Govt_Photo_ID.pdf', 'Degree_Certificate.pdf']).map((fileName, idx) => ({
      id: `${p.id}-doc-${idx}`,
      label: idx === 0 ? 'Government Photo ID / Credential' : 'Educational Qualification Certificate',
      fileName,
      kind: 'document' as const,
      previewUrl: buildFallbackPreview(
        idx === 0 ? 'GOVERNMENT PHOTO ID' : 'EDUCATIONAL DEGREE CERTIFICATE',
        `${p.name} — ${p.qualifications}`,
        idx === 0 ? 'ID PROOF' : 'DEGREE',
        false
      ),
      uploadedAt: '10 Dec 2026',
    })),
  ];
}

/* 02A. CUSTOMERS */
export function CustomersPage() {
  const { customers, restrictAccount } = useAdmin();
  const [selected, setSelected] = useState<Customer | null>(null);
  const [restrictModal, setRestrictModal] = useState<Customer | null>(null);
  const [reason, setReason] = useState('');

  const columns: ColumnDef<Customer>[] = [
    { key: 'name', header: 'Customer', sortValue: (r) => r.name, render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-[11px] text-slate-500">{r.code} • {r.phone}</div></div> },
    { key: 'loc', header: 'Locality / PIN', render: (r) => <span>{r.locality}, {r.city} ({r.pincode})</span> },
    { key: 'stats', header: 'Bookings / Pay Ref', render: (r) => <div><div>{r.totalBookings} bookings • {r.reviewsCount} reviews</div><div className="text-[11px] text-slate-500">Ref: {r.paymentRefLast}</div></div> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.accountStatus} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex gap-1.5">
          <button onClick={() => setSelected(r)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer">
            <Eye className="h-3 w-3" /> Profile
          </button>
          <button
            onClick={() => { setRestrictModal(r); setReason(''); }}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
              r.accountStatus === 'Restricted' ? 'bg-emerald-800 text-white' : 'border border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {r.accountStatus === 'Restricted' ? 'Reactivate' : 'Restrict'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Customers" subtitle="Searchable Chennai customer directory with booking/payment references and audited restriction controls" />
      <DataTable data={customers} columns={columns} searchPlaceholder="Search customer name, ID, locality, PIN..." searchText={(r) => `${r.name} ${r.code} ${r.locality} ${r.pincode} ${r.phone}`} />

      <DetailDrawer open={!!selected} onClose={() => setSelected(null)} title={selected?.name} subtitle={selected ? `${selected.code} • Registered ${selected.registeredAt}` : ''}>
        {selected && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-1">
              <div>Email: {selected.email}</div>
              <div>Phone: {selected.phone}</div>
              <div>Address: {selected.locality}, {selected.city} — {selected.pincode}</div>
              <div>Last Payment Ref: <strong>{selected.paymentRefLast}</strong></div>
              {selected.restrictionReason && <div className="text-rose-600 font-semibold">Restriction Reason: {selected.restrictionReason}</div>}
            </div>
          </div>
        )}
      </DetailDrawer>

      <Modal open={!!restrictModal} onClose={() => setRestrictModal(null)} title={restrictModal?.accountStatus === 'Restricted' ? 'Reactivate Customer Account' : 'Restrict Customer Account'}>
        {restrictModal && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              Confirmation & reason required (logged to Activity Logs). Historical records remain preserved.
            </p>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Enter reason for status change..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3" />
            <button
              disabled={!reason.trim()}
              onClick={() => {
                restrictAccount('customer', restrictModal.id, restrictModal.accountStatus !== 'Restricted', reason.trim());
                setRestrictModal(null);
              }}
              className="w-full rounded-xl bg-emerald-800 py-2.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              Confirm & Log Action
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* 02B. EXPERTS / SERVICE PROVIDERS */
export function ProvidersPage() {
  const { providers } = useAdmin();
  const [selected, setSelected] = useState<Provider | null>(null);

  const columns: ColumnDef<Provider>[] = [
    { key: 'name', header: 'Expert / Provider', sortValue: (r) => r.name, render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-[11px] text-slate-500">{r.code} • {r.category} → {r.expertiseArea}</div></div> },
    { key: 'loc', header: 'Serviceable Localities', render: (r) => <span className="text-[11px]">{r.serviceableLocalities.join(', ')}</span> },
    { key: 'earnings', header: 'Earnings / Payout', render: (r) => <div><div>Earned: <strong>₹{r.totalEarnings.toLocaleString('en-IN')}</strong></div><div className="text-[11px] text-slate-500">Pending: ₹{r.pendingPayout.toLocaleString('en-IN')}</div></div> },
    { key: 'status', header: 'Verification / Account', render: (r) => <div className="flex flex-col gap-1"><StatusBadge status={`Verif: ${r.verificationStatus}`} /><StatusBadge status={`Acct: ${r.accountStatus}`} /></div> },
    {
      key: 'actions',
      header: 'Profile',
      align: 'right',
      render: (r) => (
        <button onClick={() => setSelected(r)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer">
          View Details
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Experts / Service Providers" subtitle="Individual experts & independent professionals across Chennai categories" />
      <DataTable data={providers} columns={columns} searchPlaceholder="Search provider, category, locality..." searchText={(r) => `${r.name} ${r.category} ${r.expertiseArea} ${r.serviceableLocalities.join(' ')}`} />

      <DetailDrawer open={!!selected} onClose={() => setSelected(null)} title={selected?.name} subtitle={selected ? `${selected.category} • ${selected.expertiseArea}` : ''}>
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-1">
              <div>Qualifications: <strong>{selected.qualifications}</strong> ({selected.experienceYears} yrs)</div>
              <div>Contact: {selected.email} • {selected.phone}</div>
              <div>Serviceable Localities: {selected.serviceableLocalities.join(', ')}</div>
              <div>Submitted Docs: {selected.documentsSubmitted.join(', ')}</div>
              <div>Availability: {selected.availability.workingDays}, {selected.availability.hours}</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
              <div className="font-bold">Verification History</div>
              {selected.verificationHistory.map((h, i) => (
                <div key={i} className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2">
                  <div className="font-semibold">{h.decision} — {h.date} ({h.reviewer})</div>
                  <div className="text-slate-500">{h.reason}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

/* 02C. PROVIDER VERIFICATION */
export function ProviderVerificationPage() {
  const { providers, categories, verifyProvider, hasPermission } = useAdmin();
  const [targetId, setTargetId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<VerificationDocumentItem | null>(null);
  const [reason, setReason] = useState('');

  const target = targetId ? providers.find((p) => p.id === targetId) || null : null;
  const targetDocs = target ? getProviderVerificationDocs(target) : [];
  const setTarget = (p: Provider | null) => setTargetId(p ? p.id : null);

  const previewPdfBlobUrl = useMemo(() => {
    if (!previewDoc || !isPdfDataUrl(previewDoc)) return null;
    return dataUrlToBlobUrl(previewDoc.previewUrl);
  }, [previewDoc]);

  useEffect(() => {
    return () => {
      if (previewPdfBlobUrl) URL.revokeObjectURL(previewPdfBlobUrl);
    };
  }, [previewPdfBlobUrl]);

  const columns: ColumnDef<Provider>[] = [
    {
      key: 'name',
      header: 'Applicant & Category',
      render: (r) => {
        const docs = getProviderVerificationDocs(r);
        const photo = r.profilePhotoUrl || docs.find((d) => d.kind === 'photo')?.previewUrl;
        return (
          <div className="flex items-center gap-2.5">
            {photo && <img src={photo} alt={r.name} className="h-9 w-9 rounded-lg border border-emerald-200 object-cover shrink-0" />}
            <div>
              <div className="font-semibold">{r.name}</div>
              <div className="text-[11px] text-slate-500">{r.category} • {r.qualifications}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'req',
      header: 'Category-Specific Requirement',
      render: (r) => {
        const cat = categories.find((c) => c.name === r.category);
        return (
          <div className="text-[11px]">
            <div className="font-medium">{cat?.verificationRequirement || 'Category Proof + ID'}</div>
            <div className="text-slate-500">Docs: {r.documentsSubmitted.join(', ')}</div>
          </div>
        );
      },
    },
    { key: 'status', header: 'Verification Status', render: (r) => <StatusBadge status={r.verificationStatus} /> },
    {
      key: 'actions',
      header: 'Review',
      align: 'right',
      render: (r) => (
        <button
          disabled={!hasPermission('provider.verify')}
          onClick={() => { setTarget(r); setReason(''); }}
          className="rounded-lg bg-emerald-800 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
        >
          Review
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Provider Verification" subtitle="Category-specific qualification verification (requires provider.verify permission & audit reason)" />
      <DataTable data={providers} columns={columns} searchPlaceholder="Search applicant or category..." searchText={(r) => `${r.name} ${r.category} ${r.qualifications}`} />

      <Modal open={!!target} onClose={() => { setTarget(null); setPreviewDoc(null); }} title={`Verify ${target?.name}`} subtitle={target ? `${target.category} • ${target.qualifications}` : ''}>
        {target && (
          <div className="space-y-3 text-xs">
            {/* Expert Photo + Educational Qualification Summary */}
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 p-3">
              <img
                src={target.profilePhotoUrl || targetDocs.find((d) => d.kind === 'photo')?.previewUrl}
                alt={target.name}
                onClick={() => {
                  const photoDoc = targetDocs.find((d) => d.kind === 'photo');
                  if (photoDoc) setPreviewDoc(photoDoc);
                }}
                className="h-16 w-20 shrink-0 rounded-lg border border-emerald-200 object-cover cursor-pointer"
                title="Click to enlarge photo"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-emerald-950 dark:text-emerald-100">
                  <GraduationCap className="h-3.5 w-3.5 text-emerald-700" />
                  Educational Qualification
                </div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {target.educationalQualification?.degree || target.qualifications}
                </div>
                {target.educationalQualification && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {target.educationalQualification.institution}
                    {target.educationalQualification.graduationYear ? ` • Class of ${target.educationalQualification.graduationYear}` : ''}
                    {target.educationalQualification.registrationNo ? ` • Reg: ${target.educationalQualification.registrationNo}` : ''}
                  </div>
                )}
                <div className="text-[11px] text-slate-500">{target.categoryRequirementNote}</div>
              </div>
            </div>

            {/* Visual Documents & Photos Gallery */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Submitted Photos & Verification Documents ({targetDocs.length})
                </span>
                <span className="text-[11px] text-slate-500">Click any item to inspect full size</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {targetDocs.map((doc) => {
                  const isRealPdf = isPdfDataUrl(doc);
                  return (
                    <div
                      key={doc.id}
                      className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="block w-full bg-slate-50 dark:bg-slate-800 cursor-pointer"
                      >
                        {isRealPdf ? (
                          <div className="flex h-28 w-full flex-col items-center justify-center gap-1.5 bg-rose-50/70 dark:bg-rose-950/30 p-3">
                            <FileText className="h-8 w-8 text-rose-600" />
                            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                              PDF DOCUMENT • CLICK TO VIEW
                            </span>
                          </div>
                        ) : (
                          <img
                            src={doc.previewUrl}
                            alt={doc.label}
                            className="h-28 w-full object-cover"
                          />
                        )}
                      </button>
                      <div className="flex items-center justify-between gap-2 p-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate font-semibold text-slate-800 dark:text-slate-100">
                            {doc.kind === 'photo' ? (
                              <ImageIcon className="h-3 w-3 shrink-0 text-emerald-700" />
                            ) : (
                              <FileText className="h-3 w-3 shrink-0 text-emerald-700" />
                            )}
                            <span className="truncate">{doc.label}</span>
                          </div>
                          <div className="truncate text-[10px] text-slate-500">{doc.fileName} • {doc.uploadedAt}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" /> {isRealPdf ? 'Open PDF' : 'View'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Mandatory reviewer reason / remarks (logged to Activity Logs)..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3" />
            <div className="flex flex-wrap gap-2">
              <button disabled={!reason.trim()} onClick={() => { verifyProvider(target.id, 'Approved', reason.trim()); setTarget(null); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-800 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </button>
              <button disabled={!reason.trim()} onClick={() => { verifyProvider(target.id, 'Correction Required', reason.trim()); setTarget(null); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-100 py-2 font-semibold text-amber-900 disabled:opacity-40 cursor-pointer">
                <AlertTriangle className="h-3.5 w-3.5" /> Request Correction
              </button>
              <button disabled={!reason.trim()} onClick={() => { verifyProvider(target.id, 'Rejected', reason.trim()); setTarget(null); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-rose-600 py-2 font-semibold text-white disabled:opacity-40 cursor-pointer">
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Full-Size Document / PDF / Photo Lightbox */}
      <Modal
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.label || 'Document Preview'}
        subtitle={previewDoc ? `${previewDoc.fileName} • Uploaded ${previewDoc.uploadedAt} • Admin Verification Only` : ''}
      >
        {previewDoc && (
          <div className="space-y-3">
            {isPdfDataUrl(previewDoc) && previewPdfBlobUrl ? (
              <iframe
                src={previewPdfBlobUrl}
                title={previewDoc.fileName}
                className="w-full h-[65vh] rounded-xl border border-slate-200 bg-white"
              />
            ) : (
              <img
                src={previewDoc.previewUrl}
                alt={previewDoc.label}
                className="w-full max-h-[65vh] rounded-xl border border-slate-200 object-contain bg-slate-50"
              />
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {previewPdfBlobUrl && (
                <>
                  <a
                    href={previewPdfBlobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Open PDF in New Tab
                  </a>
                  <a
                    href={previewPdfBlobUrl}
                    download={previewDoc.fileName || 'verification-document.pdf'}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* 02D. REVIEWS & RATINGS */
export function ReviewsRatingsPage() {
  const { reviews, setReviews, addToast } = useAdmin();
  return (
    <div className="space-y-5">
      <PageHeader title="Reviews & Ratings" subtitle="Moderate customer reviews and monitor provider quality scores" />
      <div className="space-y-3">
        {reviews.map((r) => (
          <div key={r.id} className="admin-card p-4 flex items-center justify-between text-xs">
            <div>
              <div className="flex items-center gap-2 font-bold">
                <span>{r.providerName}</span>
                <span className="inline-flex items-center gap-0.5 text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-400" /> {r.rating}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 mt-1">"{r.comment}" — {r.customerName} ({r.serviceName})</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={r.status} />
              <button
                onClick={() => {
                  setReviews((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: x.status === 'Published' ? 'Hidden' : 'Published' } : x)));
                  addToast('Updated review status.', 'info');
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 font-semibold cursor-pointer"
              >
                {r.status === 'Published' ? 'Hide' : 'Publish'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* 02E. ACCOUNT RESTRICTIONS */
export function AccountRestrictionsPage() {
  const { customers, providers, restrictAccount } = useAdmin();
  const restrictedCust = customers.filter((c) => c.accountStatus === 'Restricted');
  const restrictedProv = providers.filter((p) => p.accountStatus === 'Restricted');

  return (
    <div className="space-y-5">
      <PageHeader title="Account Restrictions" subtitle="Suspended/restricted accounts prevented from new bookings while preserving historical records" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="admin-card p-5 space-y-3 text-xs">
          <div className="font-display text-sm font-bold flex items-center gap-1.5"><ShieldAlert className="h-4 w-4 text-rose-600" /> Restricted Customers ({restrictedCust.length})</div>
          {restrictedCust.length === 0 ? <p className="text-slate-500">None.</p> : restrictedCust.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-rose-200 p-3">
              <div><div className="font-bold">{c.name} ({c.code})</div><div className="text-slate-500">{c.restrictionReason}</div></div>
              <button onClick={() => restrictAccount('customer', c.id, false, 'Reactivated after review')} className="rounded-lg bg-emerald-800 px-3 py-1.5 font-semibold text-white cursor-pointer">Reactivate</button>
            </div>
          ))}
        </div>
        <div className="admin-card p-5 space-y-3 text-xs">
          <div className="font-display text-sm font-bold flex items-center gap-1.5"><ShieldAlert className="h-4 w-4 text-rose-600" /> Restricted Providers ({restrictedProv.length})</div>
          {restrictedProv.length === 0 ? <p className="text-slate-500">No restricted providers currently.</p> : restrictedProv.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-xl border border-rose-200 p-3">
              <div><div className="font-bold">{p.name} ({p.code})</div><div className="text-slate-500">{p.restrictionReason}</div></div>
              <button onClick={() => restrictAccount('provider', p.id, false, 'Reactivated after review')} className="rounded-lg bg-emerald-800 px-3 py-1.5 font-semibold text-white cursor-pointer">Reactivate</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
