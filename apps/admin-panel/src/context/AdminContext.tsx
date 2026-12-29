import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  SIDEBAR_GROUPS,
  ROLE_ALLOWED_GROUPS,
  ROLE_PERMISSIONS,
  type ModuleKey,
  type AdminRole,
  type PermissionKey,
  type DateFilterPreset,
  type Customer,
  type Provider,
  type ServiceCategory,
  type ExpertiseArea,
  type ServiceListing,
  type Booking,
  type BookingStatus,
  type PaymentStatus,
  type Transaction,
  type RefundRequest,
  type ProviderPayout,
  type SupportTicket,
  type MessageTemplate,
  type Announcement,
  type ReviewItem,
  type CustomerNotificationItem,
  type CityServiceArea,
  type AdminUser,
  type ActivityLog,
  type PlatformPolicies,
} from '../types/admin';
import {
  INITIAL_CUSTOMERS,
  INITIAL_PROVIDERS,
  INITIAL_CATEGORIES,
  INITIAL_EXPERTISE_AREAS,
  INITIAL_SERVICES,
  INITIAL_BOOKINGS,
  INITIAL_TRANSACTIONS,
  INITIAL_REFUNDS,
  INITIAL_PAYOUTS,
  INITIAL_TICKETS,
  INITIAL_TEMPLATES,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_REVIEWS,
  INITIAL_CITIES,
  INITIAL_ADMIN_USERS,
  INITIAL_ACTIVITY_LOGS,
  INITIAL_POLICIES,
} from '../data/adminMockData';
import { apiRequest, getSavedAdminSession, loginAdminJwt } from '../services/apiClient';

const STORAGE_KEY = 'rpm_dscheduling_chennai_v3';

interface PersistedData {
  customers: Customer[];
  providers: Provider[];
  categories: ServiceCategory[];
  expertiseAreas: ExpertiseArea[];
  services: ServiceListing[];
  bookings: Booking[];
  transactions: Transaction[];
  refunds: RefundRequest[];
  payouts: ProviderPayout[];
  tickets: SupportTicket[];
  templates: MessageTemplate[];
  announcements: Announcement[];
  reviews: ReviewItem[];
  cities: CityServiceArea[];
  adminUsers: AdminUser[];
  activityLogs: ActivityLog[];
  policies: PlatformPolicies;
}

function loadState(): PersistedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<PersistedData>;
      return {
        customers: p.customers || INITIAL_CUSTOMERS,
        providers: p.providers || INITIAL_PROVIDERS,
        categories: p.categories || INITIAL_CATEGORIES,
        expertiseAreas: p.expertiseAreas || INITIAL_EXPERTISE_AREAS,
        services: p.services || INITIAL_SERVICES,
        bookings: p.bookings || INITIAL_BOOKINGS,
        transactions: p.transactions || INITIAL_TRANSACTIONS,
        refunds: p.refunds || INITIAL_REFUNDS,
        payouts: p.payouts || INITIAL_PAYOUTS,
        tickets: p.tickets || INITIAL_TICKETS,
        templates: p.templates || INITIAL_TEMPLATES,
        announcements: p.announcements || INITIAL_ANNOUNCEMENTS,
        reviews: p.reviews || INITIAL_REVIEWS,
        cities: p.cities || INITIAL_CITIES,
        adminUsers: p.adminUsers || INITIAL_ADMIN_USERS,
        activityLogs: p.activityLogs || INITIAL_ACTIVITY_LOGS,
        policies: p.policies || INITIAL_POLICIES,
      };
    }
  } catch {
    // Fallback
  }
  return {
    customers: INITIAL_CUSTOMERS,
    providers: INITIAL_PROVIDERS,
    categories: INITIAL_CATEGORIES,
    expertiseAreas: INITIAL_EXPERTISE_AREAS,
    services: INITIAL_SERVICES,
    bookings: INITIAL_BOOKINGS,
    transactions: INITIAL_TRANSACTIONS,
    refunds: INITIAL_REFUNDS,
    payouts: INITIAL_PAYOUTS,
    tickets: INITIAL_TICKETS,
    templates: INITIAL_TEMPLATES,
    announcements: INITIAL_ANNOUNCEMENTS,
    reviews: INITIAL_REVIEWS,
    cities: INITIAL_CITIES,
    adminUsers: INITIAL_ADMIN_USERS,
    activityLogs: INITIAL_ACTIVITY_LOGS,
    policies: INITIAL_POLICIES,
  };
}

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AdminContextValue {
  activeModule: ModuleKey;
  navigate: (m: ModuleKey) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  currentRole: AdminRole;
  setCurrentRole: (r: AdminRole) => void;
  hasPermission: (perm: PermissionKey) => boolean;
  canAccessModule: (m: ModuleKey) => boolean;
  dateFilter: DateFilterPreset;
  setDateFilter: (f: DateFilterPreset) => void;
  customStart: string;
  setCustomStart: (v: string) => void;
  customEnd: string;
  setCustomEnd: (v: string) => void;

  // Domain
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  providers: Provider[];
  setProviders: React.Dispatch<React.SetStateAction<Provider[]>>;
  categories: ServiceCategory[];
  setCategories: React.Dispatch<React.SetStateAction<ServiceCategory[]>>;
  expertiseAreas: ExpertiseArea[];
  setExpertiseAreas: React.Dispatch<React.SetStateAction<ExpertiseArea[]>>;
  services: ServiceListing[];
  setServices: React.Dispatch<React.SetStateAction<ServiceListing[]>>;
  bookings: Booking[];
  setBookings: React.Dispatch<React.SetStateAction<Booking[]>>;
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  refunds: RefundRequest[];
  setRefunds: React.Dispatch<React.SetStateAction<RefundRequest[]>>;
  payouts: ProviderPayout[];
  setPayouts: React.Dispatch<React.SetStateAction<ProviderPayout[]>>;
  tickets: SupportTicket[];
  setTickets: React.Dispatch<React.SetStateAction<SupportTicket[]>>;
  templates: MessageTemplate[];
  setTemplates: React.Dispatch<React.SetStateAction<MessageTemplate[]>>;
  announcements: Announcement[];
  setAnnouncements: React.Dispatch<React.SetStateAction<Announcement[]>>;
  reviews: ReviewItem[];
  setReviews: React.Dispatch<React.SetStateAction<ReviewItem[]>>;
  customerNotifications: CustomerNotificationItem[];
  sendCustomerNotification: (item: Omit<CustomerNotificationItem, 'id' | 'date' | 'read'>) => void;
  toggleCustomerNotificationRead: (id: string) => void;
  moderateReview: (id: string, nextStatus: 'Published' | 'Hidden', reason: string) => void;
  cities: CityServiceArea[];
  setCities: React.Dispatch<React.SetStateAction<CityServiceArea[]>>;
  adminUsers: AdminUser[];
  setAdminUsers: React.Dispatch<React.SetStateAction<AdminUser[]>>;
  activityLogs: ActivityLog[];
  policies: PlatformPolicies;
  setPolicies: React.Dispatch<React.SetStateAction<PlatformPolicies>>;

  // Sensitive & business actions
  logActivity: (action: string, relatedRecord: string, previousValue: string, newValue: string, reason: string) => void;
  verifyProvider: (id: string, decision: Provider['verificationStatus'], reason: string) => void;
  restrictAccount: (kind: 'customer' | 'provider', id: string, restrict: boolean, reason: string) => void;
  approveService: (id: string, decision: ServiceListing['approvalStatus'], reason: string) => void;
  updateBooking: (id: string, patch: { bookingStatus?: BookingStatus; paymentStatus?: PaymentStatus; adminNotes?: string; quotationStatus?: Booking['quotationStatus'] }, reason: string) => void;
  approveRefund: (id: string, decision: 'Processed' | 'Rejected', reason: string) => void;
  processPayout: (id: string, reason: string) => void;
  exportCsv: (filename: string, headers: string[], rows: (string | number)[][]) => void;
  resetDemoData: () => void;

  toasts: Toast[];
  addToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const init = loadState();

  const [activeModule, setActiveModule] = useState<ModuleKey>('overall-view');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('rpm_admin_theme') === 'dark');
  const [currentRole, setCurrentRoleState] = useState<AdminRole>('Super Admin');
  const [dateFilter, setDateFilter] = useState<DateFilterPreset>('30d');
  const [customStart, setCustomStart] = useState('2026-11-09');
  const [customEnd, setCustomEnd] = useState('2026-12-09');

  const [customers, setCustomers] = useState(init.customers);
  const [providers, setProviders] = useState(init.providers);
  const [categories, setCategories] = useState(init.categories);
  const [expertiseAreas, setExpertiseAreas] = useState(init.expertiseAreas);
  const [services, setServices] = useState(init.services);
  const [bookings, setBookings] = useState(init.bookings);
  const [transactions, setTransactions] = useState(init.transactions);
  const [refunds, setRefunds] = useState(init.refunds);
  const [payouts, setPayouts] = useState(init.payouts);
  const [tickets, setTickets] = useState(init.tickets);
  const [templates, setTemplates] = useState(init.templates);
  const [announcements, setAnnouncements] = useState(init.announcements);
  const [reviews, setReviews] = useState(init.reviews);
  const [customerNotifications, setCustomerNotifications] = useState<CustomerNotificationItem[]>([
    {
      id: 'cn-1',
      title: 'Chennai Launch: 10% Off First Advisory Booking',
      message: 'Use code CHENNAI10 on scheduled or package consultations with verified Chennai experts.',
      targetSegment: 'All Customers',
      type: 'Promotion',
      destination: 'Explore',
      deliveryStatus: 'Delivered',
      date: '10 Dec 2026',
      read: false,
    },
    {
      id: 'cn-2',
      title: 'Welcome to RPM DScheduling Chennai',
      message: 'Browse verified experts across Online, Provider Location, and Customer Location modes.',
      targetSegment: 'New Customers',
      type: 'Announcement',
      destination: 'Home',
      deliveryStatus: 'Delivered',
      date: '09 Dec 2026',
      read: true,
    },
    {
      id: 'cn-3',
      title: 'Upcoming Booking Reminder',
      message: 'Your confirmed session starts in 2 hours. Open My Bookings to view meeting details.',
      targetSegment: 'Active Customers',
      type: 'Booking',
      destination: 'Bookings',
      deliveryStatus: 'Delivered',
      date: '10 Dec 2026',
      read: false,
    },
  ]);
  const [cities, setCities] = useState(init.cities);
  const [adminUsers, setAdminUsers] = useState(init.adminUsers);
  const [activityLogs, setActivityLogs] = useState(init.activityLogs);
  const [policies, setPolicies] = useState(init.policies);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('rpm_admin_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    try {
      const payload: PersistedData = {
        customers,
        providers,
        categories,
        expertiseAreas,
        services,
        bookings,
        transactions,
        refunds,
        payouts,
        tickets,
        templates,
        announcements,
        reviews,
        cities,
        adminUsers,
        activityLogs,
        policies,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota
    }
  }, [
    customers,
    providers,
    categories,
    expertiseAreas,
    services,
    bookings,
    transactions,
    refunds,
    payouts,
    tickets,
    templates,
    announcements,
    reviews,
    cities,
    adminUsers,
    activityLogs,
    policies,
  ]);

  const addToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const hasPermission = useCallback(
    (perm: PermissionKey) => ROLE_PERMISSIONS[currentRole].includes(perm),
    [currentRole]
  );

  const canAccessModule = useCallback(
    (m: ModuleKey) => {
      const grp = SIDEBAR_GROUPS.find((g) => g.items.some((i) => i.key === m));
      return grp ? ROLE_ALLOWED_GROUPS[currentRole].includes(grp.id) : true;
    },
    [currentRole]
  );

  const navigate = useCallback(
    (m: ModuleKey) => {
      if (!canAccessModule(m)) {
        addToast(`Role "${currentRole}" cannot access this section.`, 'error');
        return;
      }
      setActiveModule(m);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [canAccessModule, currentRole, addToast]
  );

  const setCurrentRole = useCallback(
    (r: AdminRole) => {
      setCurrentRoleState(r);
      setActiveModule('business-overview');
      loginAdminJwt(r).catch(() => {});
      addToast(`Switched active admin role to ${r}.`, 'info');
    },
    [addToast]
  );

  // Obtain RBAC JWT and synchronize live with shared API (/api/v1/state)
  useEffect(() => {
    loginAdminJwt(currentRole).catch(() => {});
  }, [currentRole]);

  useEffect(() => {
    let active = true;
    const syncFromBackend = async () => {
      try {
        const remote = await apiRequest<{
          customers?: Array<Record<string, unknown>>;
          categories?: Array<Record<string, unknown>>;
          expertiseAreas?: Array<Record<string, unknown>>;
          providers?: Array<Record<string, unknown>>;
          services?: Array<Record<string, unknown>>;
          bookings?: Array<Record<string, unknown>>;
          transactions?: Array<Record<string, unknown>>;
          payouts?: Array<Record<string, unknown>>;
          tickets?: Array<Record<string, unknown>>;
          reviews?: Array<Record<string, unknown>>;
          notifications?: Array<Record<string, unknown>>;
          activityLogs?: ActivityLog[];
        }>('/api/v1/state');
        if (!active || !remote) return;

        if (Array.isArray(remote.categories) && remote.categories.length > 0) {
          setCategories(
            remote.categories.map((rc) => ({
              id: String(rc.id),
              name: String(rc.name),
              description: String(rc.description || ''),
              verificationRequirement: String(rc.verificationRequirement || 'Govt Photo ID + Qualification'),
              commissionPct: Number(rc.commissionPct) || 12,
              defaultPrice: Number(rc.defaultPrice) || 1500,
              order: Number(rc.order) || 1,
              active: rc.active !== undefined ? Boolean(rc.active) : true,
            }))
          );
        }

        if (Array.isArray(remote.expertiseAreas) && remote.expertiseAreas.length > 0) {
          setExpertiseAreas(
            remote.expertiseAreas.map((re, idx) => ({
              id: String(re.id),
              categoryId: re.categoryId ? String(re.categoryId) : undefined,
              categoryName: String(re.categoryName || 'General'),
              name: String(re.name),
              description: String(re.description || ''),
              iconOrImage: String(re.iconOrImage || ''),
              displayOrder: Number(re.displayOrder) || idx + 1,
              qualificationField: String(re.qualificationField || 'Relevant Qualification'),
              active: re.active !== undefined ? Boolean(re.active) : true,
              customerVisible: re.customerVisible !== undefined ? Boolean(re.customerVisible) : true,
              archived: Boolean(re.archived),
              createdAt: re.createdAt ? String(re.createdAt) : '01 Dec 2026',
            }))
          );
        }

        if (Array.isArray(remote.customers)) {
          setCustomers((prev) => {
            const byId = new Map(prev.map((c) => [c.id, c]));
            for (const rc of remote.customers!) {
              const id = String(rc.id);
              if (!byId.has(id)) {
                byId.set(id, {
                  id,
                  code: String(rc.code || `CUS-CHN-${id.slice(-3)}`),
                  name: String(rc.name || 'Customer'),
                  email: String(rc.email || ''),
                  phone: String(rc.phone || '+91 98400 00000'),
                  city: String(rc.city || 'Chennai'),
                  locality: String(rc.locality || 'Adyar'),
                  pincode: String(rc.pincode || '600020'),
                  registeredAt: String(rc.joinedAt || '10 Dec 2026'),
                  totalBookings: Number(rc.totalBookings) || 0,
                  paymentRefLast: '-',
                  reviewsCount: 0,
                  accountStatus: rc.status === 'Restricted' ? 'Restricted' : 'Active',
                });
              }
            }
            return Array.from(byId.values());
          });
        }

        if (Array.isArray(remote.reviews)) {
          setReviews((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            for (const rr of remote.reviews!) {
              const id = String(rr.id);
              const existing = byId.get(id);
              if (existing) {
                byId.set(id, {
                  ...existing,
                  status: (rr.status === 'Hidden' ? 'Hidden' : 'Published'),
                  flagged: rr.flagged !== undefined ? Boolean(rr.flagged) : existing.flagged,
                  moderationReason: (rr.moderationReason as string) || existing.moderationReason,
                });
              } else {
                byId.set(id, {
                  id,
                  bookingId: String(rr.bookingId || 'RDS-BK-9051'),
                  customerName: String(rr.customerName || 'Customer'),
                  providerName: String(rr.providerName || 'Verified Expert'),
                  serviceName: String(rr.serviceName || 'Advisory Service'),
                  rating: Number(rr.rating) || 5,
                  comment: String(rr.comment || ''),
                  date: String(rr.date || '10 Dec 2026'),
                  flagged: Boolean(rr.flagged),
                  status: rr.status === 'Hidden' ? 'Hidden' : 'Published',
                  moderationReason: rr.moderationReason as string | undefined,
                });
              }
            }
            return Array.from(byId.values());
          });
        }

        if (Array.isArray(remote.notifications)) {
          const custNotifs = remote.notifications.filter((n) => !n.audience || n.audience === 'customer');
          if (custNotifs.length > 0) {
            setCustomerNotifications((prev) => {
              const byId = new Map(prev.map((n) => [n.id, n]));
              for (const rn of custNotifs) {
                const id = String(rn.id);
                byId.set(id, {
                  id,
                  title: String(rn.title || 'Update'),
                  message: String(rn.message || ''),
                  targetSegment: (rn.targetSegment as CustomerNotificationItem['targetSegment']) || 'All Customers',
                  type: (rn.type as CustomerNotificationItem['type']) || 'Announcement',
                  destination: String(rn.destination || 'Home'),
                  deliveryStatus: (rn.deliveryStatus as CustomerNotificationItem['deliveryStatus']) || 'Delivered',
                  date: String(rn.date || '10 Dec 2026'),
                  read: Boolean(rn.read),
                });
              }
              return Array.from(byId.values());
            });
          }
        }

        if (Array.isArray(remote.providers)) {
          setProviders((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            for (const rp of remote.providers!) {
              const id = String(rp.id);
              const existing = byId.get(id);
              if (existing) {
                byId.set(id, {
                  ...existing,
                  verificationStatus: (rp.verificationStatus as Provider['verificationStatus']) || existing.verificationStatus,
                  accountStatus: (rp.accountStatus as Provider['accountStatus']) || existing.accountStatus,
                  totalEarnings: rp.totalEarnings !== undefined ? Number(rp.totalEarnings) : existing.totalEarnings,
                  pendingPayout: rp.walletBalance !== undefined ? Number(rp.walletBalance) : (rp.pendingPayout !== undefined ? Number(rp.pendingPayout) : existing.pendingPayout),
                  selectedCategories: Array.isArray(rp.selectedCategories)
                    ? (rp.selectedCategories as Provider['selectedCategories'])
                    : existing.selectedCategories,
                  servicePrice: rp.servicePrice !== undefined ? Number(rp.servicePrice) : existing.servicePrice,
                  qualifications: (rp.qualifications as string) || existing.qualifications,
                  educationalQualification: (rp.educationalQualification as Provider['educationalQualification']) || existing.educationalQualification,
                  profilePhotoUrl: (rp.profilePhotoUrl as string) || existing.profilePhotoUrl,
                  verificationDocuments: Array.isArray(rp.verificationDocuments)
                    ? (rp.verificationDocuments as Provider['verificationDocuments'])
                    : existing.verificationDocuments,
                  documentsSubmitted: Array.isArray(rp.documentsSubmitted)
                    ? (rp.documentsSubmitted as string[])
                    : existing.documentsSubmitted,
                  verificationHistory: Array.isArray(rp.verificationHistory)
                    ? (rp.verificationHistory as Provider['verificationHistory'])
                    : existing.verificationHistory,
                });
              } else {
                byId.set(id, {
                  id,
                  code: String(rp.code || `PRV-CHN-${id.slice(-3)}`),
                  name: String(rp.name || 'New Expert'),
                  email: String(rp.email || ''),
                  phone: String(rp.phone || '+91 98400 00000'),
                  category: String(rp.category || 'Legal Services'),
                  selectedCategories: Array.isArray(rp.selectedCategories)
                    ? (rp.selectedCategories as Provider['selectedCategories'])
                    : undefined,
                  servicePrice: rp.servicePrice !== undefined ? Number(rp.servicePrice) : undefined,
                  expertiseArea: String(rp.expertiseArea || 'General Advisory'),
                  qualifications: String(rp.qualifications || 'Degree Submitted'),
                  educationalQualification: rp.educationalQualification as Provider['educationalQualification'],
                  profilePhotoUrl: rp.profilePhotoUrl as string | undefined,
                  verificationDocuments: Array.isArray(rp.verificationDocuments)
                    ? (rp.verificationDocuments as Provider['verificationDocuments'])
                    : undefined,
                  experienceYears: Number(rp.experienceYears) || 3,
                  city: String(rp.city || 'Chennai'),
                  serviceableLocalities: Array.isArray(rp.serviceableLocalities) ? (rp.serviceableLocalities as string[]) : ['Adyar'],
                  documentsSubmitted: Array.isArray(rp.documentsSubmitted) ? (rp.documentsSubmitted as string[]) : [],
                  categoryRequirementNote: 'Submitted via Expertise App registration',
                  verificationStatus: (rp.verificationStatus as Provider['verificationStatus']) || 'Pending',
                  verificationHistory: [],
                  accountStatus: (rp.accountStatus === 'Active' || rp.accountStatus === 'Restricted' ? rp.accountStatus : 'Inactive'),
                  rating: Number(rp.rating) || 5.0,
                  reviewsCount: Number(rp.reviewsCount) || 0,
                  totalEarnings: Number(rp.totalEarnings) || 0,
                  pendingPayout: Number(rp.pendingPayout) || 0,
                  availability: {
                    workingDays: 'Mon–Sat',
                    hours: '10:00 AM – 06:00 PM',
                    slotMins: 45,
                    blockedDates: 'None',
                  },
                });
              }
            }
            return Array.from(byId.values());
          });
        }

        if (Array.isArray(remote.services)) {
          setServices((prev) => {
            const byId = new Map(prev.map((s) => [s.id, s]));
            for (const rs of remote.services!) {
              const id = String(rs.id);
              const existing = byId.get(id);
              if (existing) {
                byId.set(id, {
                  ...existing,
                  approvalStatus: (rs.approvalStatus as ServiceListing['approvalStatus']) || existing.approvalStatus,
                  published: Boolean(rs.published),
                });
              } else {
                byId.set(id, {
                  id,
                  code: String(rs.code || `SRV-CHN-${id.slice(-3)}`),
                  name: String(rs.name || 'New Service'),
                  description: String(rs.description || ''),
                  category: String(rs.category || 'Legal Services'),
                  expertiseArea: String(rs.expertiseArea || 'General Advisory'),
                  providerId: String(rs.providerId || 'prv-1'),
                  providerName: String(rs.providerName || 'Expert'),
                  pricingModel: (rs.pricingModel as ServiceListing['pricingModel']) || 'Fixed',
                  providerPrice: Number(rs.providerPrice) || 1500,
                  sessionCount: Number(rs.sessionCount) || 1,
                  commissionPct: Number(rs.commissionPct) || 14,
                  customerPrice: Number(rs.customerPrice) || 1710,
                  durationMins: Number(rs.durationMins) || 45,
                  travelCharge: Number(rs.travelCharge) || 0,
                  bookingModels: Array.isArray(rs.bookingModels) ? (rs.bookingModels as ServiceListing['bookingModels']) : ['Scheduled Appointment'],
                  deliveryModes: Array.isArray(rs.deliveryModes) ? (rs.deliveryModes as ServiceListing['deliveryModes']) : ['Online'],
                  locations: Array.isArray(rs.locations) ? (rs.locations as string[]) : ['Adyar'],
                  cancellationPolicy: String(rs.cancellationPolicy || 'Free cancellation up to 12 hours prior.'),
                  approvalStatus: (rs.approvalStatus as ServiceListing['approvalStatus']) || 'Pending',
                  published: Boolean(rs.published),
                });
              }
            }
            return Array.from(byId.values());
          });
        }

        if (Array.isArray(remote.bookings)) {
          setBookings((prev) => {
            const byRef = new Map(prev.map((b) => [b.bookingId, b]));
            for (const rb of remote.bookings!) {
              const ref = String(rb.bookingId || rb.id);
              const existing = byRef.get(ref);
              if (existing) {
                byRef.set(ref, {
                  ...existing,
                  bookingStatus: (rb.bookingStatus as BookingStatus) || existing.bookingStatus,
                  paymentStatus: (rb.paymentStatus as PaymentStatus) || existing.paymentStatus,
                  quotationStatus: (rb.quotationStatus as Booking['quotationStatus']) || existing.quotationStatus,
                });
              } else {
                byRef.set(ref, {
                  id: String(rb.id || ref),
                  bookingId: ref,
                  customerId: 'cus-1',
                  customerName: String(rb.customerName || 'Customer'),
                  providerId: String(rb.providerId || 'prv-1'),
                  providerName: String(rb.providerName || 'Expert'),
                  serviceId: String(rb.serviceId || 'srv-1'),
                  serviceName: String(rb.serviceName || 'Advisory Service'),
                  category: String(rb.category || 'Legal Services'),
                  bookingModel: (rb.bookingModel as Booking['bookingModel']) || 'Scheduled Appointment',
                  deliveryMode: (rb.deliveryMode as Booking['deliveryMode']) || 'Online',
                  date: String(rb.date || '10 Dec 2026'),
                  time: String(rb.time || '04:00 PM'),
                  durationMins: Number(rb.durationMins) || 45,
                  locality: String(rb.customerLocality || 'Adyar'),
                  locationOrMeeting: String(rb.locationOrMeeting || 'Online Video Room'),
                  quotedPrice: Number(rb.quotedAmount || rb.totalAmount) || 0,
                  finalPrice: Number(rb.totalAmount) || 0,
                  paymentStatus: (rb.paymentStatus as PaymentStatus) || 'Unpaid',
                  bookingStatus: (rb.bookingStatus as BookingStatus) || 'Requested',
                  quotationStatus: rb.quotationStatus as Booking['quotationStatus'],
                  isToday: Boolean(rb.isToday),
                  adminNotes: '',
                });
              }
            }
            return Array.from(byRef.values());
          });
        }

        if (Array.isArray(remote.tickets)) {
          setTickets((prev) => {
            const byRef = new Map(prev.map((t) => [t.ticketId || t.id, t]));
            const incoming: SupportTicket[] = [];
            for (const rt of remote.tickets!) {
              const ref = String(rt.ticketId || rt.id);
              const existing = byRef.get(ref);
              const mapped: SupportTicket = {
                id: String(rt.id || existing?.id || ref),
                ticketId: ref,
                kind: (rt.kind as SupportTicket['kind']) || existing?.kind || 'Support Ticket',
                requester: String(rt.requester || existing?.requester || 'Customer'),
                relatedBookingId: rt.relatedBookingId ? String(rt.relatedBookingId) : existing?.relatedBookingId,
                category: String(rt.category || existing?.category || 'General'),
                subject: String(rt.subject || existing?.subject || 'Support Request'),
                priority: (rt.priority as SupportTicket['priority']) || existing?.priority || 'Medium',
                assignedAdmin: String(rt.assignedAdmin || existing?.assignedAdmin || 'Meera Nair'),
                status: (rt.status as SupportTicket['status']) || existing?.status || 'Open',
                internalNotes: String(rt.reply ?? rt.internalNotes ?? existing?.internalNotes ?? ''),
                createdAt: String(rt.createdAt || existing?.createdAt || 'Today'),
              };
              byRef.delete(ref);
              incoming.push(mapped);
            }
            return [...incoming, ...Array.from(byRef.values())];
          });
        }

        if (Array.isArray(remote.transactions) && remote.transactions.length > 0) {
          setTransactions((prev) => {
            const byRef = new Map(prev.map((t) => [t.txnId || t.id, t]));
            const incoming: Transaction[] = [];
            for (const rt of remote.transactions!) {
              const ref = String(rt.txId || rt.txnId || rt.id);
              const existing = byRef.get(ref);
              const gross = Number(rt.grossAmount) || existing?.grossAmount || 0;
              const comm = Number(rt.commissionAmount) || existing?.commissionAmount || 0;
              const mapped: Transaction = {
                id: String(rt.id || existing?.id || ref),
                txnId: ref,
                bookingId: String(rt.bookingId || existing?.bookingId || ''),
                customerName: String(rt.customerName || existing?.customerName || 'Customer'),
                providerName: String(rt.providerName || existing?.providerName || 'Expert'),
                date: String(rt.date || existing?.date || 'Today'),
                grossAmount: gross,
                collectedAmount: Number(rt.collectedAmount ?? gross),
                commissionAmount: comm,
                providerPayable: Number(rt.providerPayable ?? Math.max(0, gross - comm)),
                paymentMethod: (String(rt.paymentMethod || 'UPI').startsWith('UPI') ? 'UPI' : (rt.paymentMethod as Transaction['paymentMethod'])) || 'UPI',
                gatewayRef: String(rt.gatewayRef || rt.idempotencyKey || ref),
                status: (rt.status as Transaction['status']) || 'Collected',
              };
              byRef.delete(ref);
              incoming.push(mapped);
            }
            return [...incoming, ...Array.from(byRef.values())];
          });
        }

        if (Array.isArray(remote.payouts) && remote.payouts.length > 0) {
          setPayouts((prev) => {
            const byRef = new Map(prev.map((po) => [po.payoutId || po.id, po]));
            const incoming: ProviderPayout[] = [];
            for (const rp of remote.payouts!) {
              const ref = String(rp.payoutId || rp.id);
              const existing = byRef.get(ref);
              const mapped: ProviderPayout = {
                id: String(rp.id || existing?.id || ref),
                payoutId: ref,
                providerName: String(rp.providerName || existing?.providerName || 'Expert'),
                period: String(rp.period || existing?.period || 'Instant Withdrawal'),
                grossEarnings: Number(rp.gross ?? rp.grossEarnings ?? rp.payableAmount ?? 0),
                commissionDeducted: Number(rp.commission ?? rp.commissionDeducted ?? 0),
                refundAdjustments: Number(rp.refundAdjustments ?? 0),
                payableAmount: Number(rp.netPayable ?? rp.payableAmount ?? 0),
                status: (rp.status as ProviderPayout['status']) || 'Processed',
              };
              byRef.delete(ref);
              incoming.push(mapped);
            }
            return [...incoming, ...Array.from(byRef.values())];
          });
        }
      } catch {
        // Offline / localStorage fallback remains active
      }
    };
    syncFromBackend();
    const timer = setInterval(syncFromBackend, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const logActivity = useCallback(
    (action: string, relatedRecord: string, previousValue: string, newValue: string, reason: string) => {
      const entry: ActivityLog = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: '09 Dec 2026, Just now',
        actor: 'Kavya Sharma',
        role: currentRole,
        action,
        relatedRecord,
        previousValue,
        newValue,
        reason: reason || 'Admin action',
      };
      setActivityLogs((prev) => [entry, ...prev]);
    },
    [currentRole]
  );

  const verifyProvider = useCallback(
    (id: string, decision: Provider['verificationStatus'], reason: string) => {
      if (!hasPermission('provider.verify')) {
        addToast('Permission denied: requires provider.verify.', 'error');
        return;
      }
      const targetProv = providers.find((p) => p.id === id);
      if (!targetProv) return;
      const session = getSavedAdminSession();
      const actorName = session?.name || 'Darshan';
      const actorRole = session?.roleLabel || currentRole;
      const nowIso = new Date().toISOString();

      void (async () => {
        try {
          const updated = await apiRequest<Provider>(`/api/v1/providers/${id}/verify`, {
            method: 'PATCH',
            body: JSON.stringify({ decision, reason, actor: actorName, role: actorRole }),
          });
          setProviders((prev) =>
            prev.map((p) => {
              if (p.id !== id) return p;
              if (updated && updated.id) return { ...p, ...updated };
              return {
                ...p,
                verificationStatus: decision,
                accountStatus: decision === 'Approved' ? 'Active' : p.accountStatus,
                verificationHistory: [
                  { date: nowIso.slice(0, 10), timestamp: nowIso, reviewer: `${actorName} (${actorRole})`, fromStatus: p.verificationStatus, decision, reason },
                  ...p.verificationHistory,
                ],
              };
            })
          );
          if (decision !== 'Approved') {
            setServices((prev) => prev.map((s) => (s.providerId === id ? { ...s, published: false } : s)));
          }
          logActivity('Provider Verification', `${targetProv.code} (${targetProv.name})`, targetProv.verificationStatus, decision, reason);
          addToast(`Provider verification marked ${decision}.`, 'success');
        } catch (err: any) {
          addToast(err?.message || 'Verification decision rejected by backend.', 'error');
        }
      })();
    },
    [hasPermission, providers, currentRole, logActivity, addToast]
  );

  const restrictAccount = useCallback(
    (kind: 'customer' | 'provider', id: string, restrict: boolean, reason: string) => {
      const next = restrict ? 'Restricted' : 'Active';
      if (kind === 'customer') {
        setCustomers((prev) =>
          prev.map((c) => {
            if (c.id !== id) return c;
            logActivity(restrict ? 'Restricted Customer' : 'Reactivated Customer', `${c.code} (${c.name})`, c.accountStatus, next, reason);
            return { ...c, accountStatus: next, restrictionReason: restrict ? reason : undefined };
          })
        );
      } else {
        const nextProvStatus = restrict ? 'Suspended' : 'Active';
        apiRequest(`/api/v1/providers/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ accountStatus: nextProvStatus, reason }),
        }).catch(() => {});
        setProviders((prev) =>
          prev.map((p) => {
            if (p.id !== id) return p;
            logActivity(restrict ? 'Restricted Provider' : 'Reactivated Provider', `${p.code} (${p.name})`, p.accountStatus, nextProvStatus, reason);
            return { ...p, accountStatus: nextProvStatus as Provider['accountStatus'], restrictionReason: restrict ? reason : undefined };
          })
        );
        if (restrict) {
          setServices((prev) => prev.map((s) => (s.providerId === id ? { ...s, published: false } : s)));
        }
      }
      addToast(`Account status updated to ${next}.`, 'info');
    },
    [logActivity, addToast]
  );

  const approveService = useCallback(
    (id: string, decision: ServiceListing['approvalStatus'], reason: string) => {
      if (!hasPermission('service.approve')) {
        addToast('Permission denied: requires service.approve.', 'error');
        return;
      }
      setServices((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const provider = providers.find((p) => p.id === s.providerId);
          const eligible = provider && provider.verificationStatus === 'Approved' && provider.accountStatus === 'Active';
          if (decision === 'Approved' && !eligible) {
            addToast(`Cannot publish: provider ${s.providerName} is not Approved & Active.`, 'error');
            return s;
          }
          logActivity('Service Approval', `${s.code} (${s.name})`, s.approvalStatus, decision, reason);
          apiRequest(`/api/v1/services/${id}/approve`, {
            method: 'PATCH',
            body: JSON.stringify({ decision, reason, actor: 'Kavya Sharma', role: currentRole }),
          }).catch(() => {});
          return { ...s, approvalStatus: decision, published: decision === 'Approved' };
        })
      );
      addToast(`Service ${decision.toLowerCase()}.`, decision === 'Approved' ? 'success' : 'info');
    },
    [hasPermission, providers, logActivity, addToast]
  );

  const updateBooking = useCallback(
    (
      id: string,
      patch: { bookingStatus?: BookingStatus; paymentStatus?: PaymentStatus; adminNotes?: string; quotationStatus?: Booking['quotationStatus'] },
      reason: string
    ) => {
      if (!hasPermission('booking.manage')) {
        addToast('Permission denied: requires booking.manage.', 'error');
        return;
      }
      setBookings((prev) =>
        prev.map((b) => {
          if (b.id !== id) return b;
          const prevLabel = `${b.bookingStatus} / ${b.paymentStatus}`;
          const nextBooking = patch.bookingStatus || b.bookingStatus;
          const nextPayment = patch.paymentStatus || b.paymentStatus;
          logActivity('Updated Booking', b.bookingId, prevLabel, `${nextBooking} / ${nextPayment}`, reason);
          apiRequest(`/api/v1/bookings/${b.bookingId}`, {
            method: 'PATCH',
            body: JSON.stringify({ ...patch, reason, actor: 'Kavya Sharma', role: currentRole }),
          }).catch(() => {});
          return { ...b, ...patch };
        })
      );
      addToast('Booking updated & logged.', 'success');
    },
    [hasPermission, logActivity, addToast]
  );

  const approveRefund = useCallback(
    (id: string, decision: 'Processed' | 'Rejected', reason: string) => {
      if (!hasPermission('refund.approve')) {
        addToast('Permission denied: requires refund.approve (Finance/Super Admin).', 'error');
        return;
      }
      setRefunds((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          logActivity(`Refund ${decision}`, `${r.refundId} (${r.bookingId})`, r.status, decision, reason);
          if (decision === 'Processed') {
            apiRequest('/api/v1/refunds', {
              method: 'POST',
              body: JSON.stringify({ bookingId: r.bookingId, amount: r.amount, reason, actor: 'Kavya Sharma', role: currentRole }),
            }).catch(() => {});
            setTransactions((txs) =>
              txs.map((t) => (t.txnId === r.txnId ? { ...t, status: 'Refunded' } : t))
            );
            setBookings((bks) =>
              bks.map((b) => (b.bookingId === r.bookingId ? { ...b, paymentStatus: 'Refunded' } : b))
            );
          }
          return { ...r, status: decision };
        })
      );
      addToast(`Refund ${decision.toLowerCase()}.`, decision === 'Processed' ? 'success' : 'info');
    },
    [hasPermission, logActivity, addToast]
  );

  const processPayout = useCallback(
    (id: string, reason: string) => {
      if (!hasPermission('payout.process')) {
        addToast('Permission denied: requires payout.process (Finance/Super Admin).', 'error');
        return;
      }
      setPayouts((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          logActivity('Processed Provider Payout', `${p.payoutId} (${p.providerName})`, p.status, `Processed ₹${p.payableAmount}`, reason);
          apiRequest(`/api/v1/payouts/${p.payoutId}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'Processed', reason, actor: 'Kavya Sharma', role: currentRole }),
          }).catch(() => {});
          return { ...p, status: 'Processed' };
        })
      );
      addToast('Provider payout marked Processed.', 'success');
    },
    [hasPermission, logActivity, addToast]
  );

  const sendCustomerNotification = useCallback(
    (item: Omit<CustomerNotificationItem, 'id' | 'date' | 'read'>) => {
      const today = '10 Dec 2026';
      const dup = customerNotifications.find(
        (n) => n.title.trim().toLowerCase() === item.title.trim().toLowerCase() && n.targetSegment === item.targetSegment && n.date === today
      );
      if (dup) {
        addToast('Duplicate notification prevented (already sent to this segment today).', 'error');
        return;
      }
      const created: CustomerNotificationItem = {
        ...item,
        id: `cn-${Date.now()}`,
        date: today,
        read: false,
      };
      setCustomerNotifications((prev) => [created, ...prev]);
      logActivity('Sent Customer Notification', `${created.targetSegment} (${created.type})`, '-', created.title, created.message);
      apiRequest('/api/v1/notifications', {
        method: 'POST',
        body: JSON.stringify({
          audience: 'customer',
          ...item,
          date: today,
          actor: 'Kavya Sharma',
          role: currentRole,
        }),
      }).catch(() => {});
      addToast(`Notification dispatched to ${item.targetSegment}.`, 'success');
    },
    [customerNotifications, currentRole, logActivity, addToast]
  );

  const toggleCustomerNotificationRead = useCallback((id: string) => {
    setCustomerNotifications((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n;
        const nextRead = !n.read;
        apiRequest(`/api/v1/notifications/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ read: nextRead }),
        }).catch(() => {});
        return { ...n, read: nextRead };
      })
    );
  }, []);

  const moderateReview = useCallback(
    (id: string, nextStatus: 'Published' | 'Hidden', reason: string) => {
      setReviews((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          logActivity(`Review ${nextStatus}`, `${r.providerName} (${r.customerName})`, r.status, nextStatus, reason);
          apiRequest(`/api/v1/reviews/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: nextStatus, reason, actor: 'Kavya Sharma', role: currentRole }),
          }).catch(() => {});
          return { ...r, status: nextStatus, moderationReason: reason };
        })
      );
      addToast(`Review marked ${nextStatus}.`, 'success');
    },
    [currentRole, logActivity, addToast]
  );

  const exportCsv = useCallback(
    (filename: string, headers: string[], rows: (string | number)[][]) => {
      const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
      const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      addToast(`Exported ${filename}`, 'success');
    },
    [addToast]
  );

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setCustomers(INITIAL_CUSTOMERS);
    setProviders(INITIAL_PROVIDERS);
    setCategories(INITIAL_CATEGORIES);
    setExpertiseAreas(INITIAL_EXPERTISE_AREAS);
    setServices(INITIAL_SERVICES);
    setBookings(INITIAL_BOOKINGS);
    setTransactions(INITIAL_TRANSACTIONS);
    setRefunds(INITIAL_REFUNDS);
    setPayouts(INITIAL_PAYOUTS);
    setTickets(INITIAL_TICKETS);
    setTemplates(INITIAL_TEMPLATES);
    setAnnouncements(INITIAL_ANNOUNCEMENTS);
    setReviews(INITIAL_REVIEWS);
    setCities(INITIAL_CITIES);
    setAdminUsers(INITIAL_ADMIN_USERS);
    setActivityLogs(INITIAL_ACTIVITY_LOGS);
    setPolicies(INITIAL_POLICIES);
    addToast('Reset to Chennai pilot sample data.', 'info');
  }, [addToast]);

  return (
    <AdminContext.Provider
      value={{
        activeModule,
        navigate,
        sidebarCollapsed,
        setSidebarCollapsed,
        darkMode,
        toggleDarkMode: () => setDarkMode((d) => !d),
        currentRole,
        setCurrentRole,
        hasPermission,
        canAccessModule,
        dateFilter,
        setDateFilter,
        customStart,
        setCustomStart,
        customEnd,
        setCustomEnd,
        customers,
        setCustomers,
        providers,
        setProviders,
        categories,
        setCategories,
        expertiseAreas,
        setExpertiseAreas,
        services,
        setServices,
        bookings,
        setBookings,
        transactions,
        setTransactions,
        refunds,
        setRefunds,
        payouts,
        setPayouts,
        tickets,
        setTickets,
        templates,
        setTemplates,
        announcements,
        setAnnouncements,
        reviews,
        setReviews,
        customerNotifications,
        sendCustomerNotification,
        toggleCustomerNotificationRead,
        moderateReview,
        cities,
        setCities,
        adminUsers,
        setAdminUsers,
        activityLogs,
        policies,
        setPolicies,
        logActivity,
        verifyProvider,
        restrictAccount,
        approveService,
        updateBooking,
        approveRefund,
        processPayout,
        exportCsv,
        resetDemoData,
        toasts,
        addToast,
        dismissToast,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}
