export type ModuleKey =
  // 01. Dashboard
  | 'overall-view'
  | 'business-overview'
  | 'todays-operations'
  | 'analytics-reports'
  // 02. User Management
  | 'customers'
  | 'providers'
  | 'provider-verification'
  | 'reviews-ratings'
  | 'account-restrictions'
  // 03. Customer App Management
  | 'customer-registration-overview'
  | 'customer-reviews-ratings'
  | 'customer-notifications'
  // 04. Expertise & Services
  | 'categories'
  | 'areas-of-expertise'
  | 'service-listings'
  | 'service-approval'
  | 'pricing-packages'
  | 'booking-delivery-models'
  | 'availability-management'
  // 05. Booking Management
  | 'bookings-all'
  | 'bookings-today'
  | 'bookings-pending'
  | 'bookings-upcoming'
  | 'bookings-in-progress'
  | 'bookings-completed'
  | 'bookings-cancelled-rescheduled'
  | 'bookings-disputes'
  | 'bookings-customer-view'
  // 05. Finance Management
  | 'transactions'
  | 'refunds'
  | 'provider-payouts'
  | 'platform-commission'
  | 'revenue-reports'
  // 06. Communication & Support
  | 'support-tickets'
  | 'customer-complaints'
  | 'provider-support'
  | 'notifications'
  | 'message-templates'
  | 'announcements'
  // 08. Platform Settings
  | 'cities-service-areas'
  | 'admin-users-permissions'
  | 'booking-policies'
  | 'payment-config'
  | 'commission-config'
  | 'general-settings'
  | 'activity-logs'
  // 09. Dispute & Resolution Centre
  | 'disputes-all'
  | 'disputes-customer'
  | 'disputes-expert'
  | 'disputes-payment'
  | 'disputes-quality'
  | 'disputes-noshow'
  | 'disputes-refunds'
  | 'disputes-investigation'
  | 'disputes-resolved'
  | 'disputes-escalated'
  | 'disputes-history'
  // 10. Demand & Coverage Analytics
  | 'demand-overview'
  | 'demand-expertise'
  | 'demand-services'
  | 'demand-unfulfilled'
  | 'demand-localities'
  | 'demand-availability'
  | 'demand-gaps'
  | 'demand-search-trends'
  | 'demand-category-perf'
  | 'demand-city-expansion';

export type AdminRole =
  | 'Super Admin'
  | 'Operations Admin'
  | 'Finance Admin'
  | 'Support Admin';

export type PermissionKey =
  | 'provider.verify'
  | 'service.approve'
  | 'booking.manage'
  | 'refund.approve'
  | 'payout.process'
  | 'commission.manage'
  | 'settings.manage'
  | 'admin.manage';

export const ALL_PERMISSIONS: { key: PermissionKey; label: string }[] = [
  { key: 'provider.verify', label: 'Verify / Reject Providers' },
  { key: 'service.approve', label: 'Approve / Publish Services' },
  { key: 'booking.manage', label: 'Manage Bookings & Disputes' },
  { key: 'refund.approve', label: 'Approve / Process Refunds' },
  { key: 'payout.process', label: 'Process Provider Payouts' },
  { key: 'commission.manage', label: 'Configure Commission Rules' },
  { key: 'settings.manage', label: 'Manage Platform Settings' },
  { key: 'admin.manage', label: 'Manage Admin Users & Roles' },
];

export const ADMIN_ROLES: AdminRole[] = [
  'Super Admin',
  'Operations Admin',
  'Finance Admin',
  'Support Admin',
];

export const ROLE_PERMISSIONS: Record<AdminRole, PermissionKey[]> = {
  'Super Admin': [
    'provider.verify',
    'service.approve',
    'booking.manage',
    'refund.approve',
    'payout.process',
    'commission.manage',
    'settings.manage',
    'admin.manage',
  ],
  'Operations Admin': ['provider.verify', 'service.approve', 'booking.manage'],
  'Finance Admin': ['refund.approve', 'payout.process', 'commission.manage'],
  'Support Admin': ['booking.manage'],
};

export const ROLE_ALLOWED_GROUPS: Record<AdminRole, string[]> = {
  'Super Admin': ['dashboard', 'users', 'customer-app', 'services', 'bookings', 'finance', 'support', 'settings', 'disputes', 'demand-analytics'],
  'Operations Admin': ['dashboard', 'users', 'customer-app', 'services', 'bookings', 'settings', 'disputes', 'demand-analytics'],
  'Finance Admin': ['dashboard', 'finance', 'settings', 'disputes'],
  'Support Admin': ['dashboard', 'users', 'customer-app', 'bookings', 'support', 'disputes'],
};

export interface NavGroup {
  id: string;
  num: string;
  label: string;
  items: { key: ModuleKey; label: string }[];
}

export const SIDEBAR_GROUPS: NavGroup[] = [
  {
    id: 'dashboard',
    num: '01',
    label: 'Dashboard',
    items: [
      { key: 'overall-view', label: 'Overall View' },
      { key: 'business-overview', label: 'Business Overview' },
      { key: 'todays-operations', label: "Today's Operations" },
      { key: 'analytics-reports', label: 'Analytics & Reports' },
    ],
  },
  {
    id: 'users',
    num: '02',
    label: 'User Management',
    items: [
      { key: 'customers', label: 'Customers' },
      { key: 'providers', label: 'Experts / Service Providers' },
      { key: 'provider-verification', label: 'Provider Verification' },
      { key: 'account-restrictions', label: 'Account Restrictions' },
    ],
  },
  {
    id: 'customer-app',
    num: '03',
    label: 'Customer App Management',
    items: [
      { key: 'customer-registration-overview', label: 'Customer Registration Overview' },
      { key: 'customer-reviews-ratings', label: 'Customer Reviews & Ratings' },
      { key: 'customer-notifications', label: 'Customer Notifications' },
    ],
  },
  {
    id: 'services',
    num: '04',
    label: 'Expertise & Services',
    items: [
      { key: 'categories', label: 'Categories' },
      { key: 'areas-of-expertise', label: 'Areas of Expertise' },
      { key: 'service-listings', label: 'Service Listings' },
      { key: 'service-approval', label: 'Service Approval' },
      { key: 'pricing-packages', label: 'Pricing & Packages' },
      { key: 'booking-delivery-models', label: 'Booking & Delivery Models' },
      { key: 'availability-management', label: 'Availability Management' },
    ],
  },
  {
    id: 'bookings',
    num: '05',
    label: 'Booking Management',
    items: [
      { key: 'bookings-all', label: 'All Bookings' },
      { key: 'bookings-today', label: "Today's Bookings" },
      { key: 'bookings-pending', label: 'Pending Confirmation' },
      { key: 'bookings-upcoming', label: 'Upcoming Bookings' },
      { key: 'bookings-in-progress', label: 'In Progress' },
      { key: 'bookings-completed', label: 'Completed' },
      { key: 'bookings-cancelled-rescheduled', label: 'Cancelled & Rescheduled' },
      { key: 'bookings-disputes', label: 'Disputes & Issues' },
      { key: 'bookings-customer-view', label: 'Customer Booking View' },
    ],
  },
  {
    id: 'finance',
    num: '06',
    label: 'Finance Management',
    items: [
      { key: 'transactions', label: 'Transactions' },
      { key: 'refunds', label: 'Refunds' },
      { key: 'provider-payouts', label: 'Provider Payouts' },
      { key: 'platform-commission', label: 'Platform Commission' },
      { key: 'revenue-reports', label: 'Revenue Reports' },
    ],
  },
  {
    id: 'support',
    num: '07',
    label: 'Communication & Support',
    items: [
      { key: 'support-tickets', label: 'Support Tickets' },
      { key: 'customer-complaints', label: 'Customer Complaints' },
      { key: 'provider-support', label: 'Provider Support' },
      { key: 'notifications', label: 'Notifications' },
      { key: 'message-templates', label: 'Message Templates' },
      { key: 'announcements', label: 'Announcements' },
    ],
  },
  {
    id: 'settings',
    num: '08',
    label: 'Platform Settings',
    items: [
      { key: 'cities-service-areas', label: 'Cities & Service Areas' },
      { key: 'admin-users-permissions', label: 'Admin Users & Permissions' },
      { key: 'booking-policies', label: 'Booking Policies' },
      { key: 'payment-config', label: 'Payment Configuration' },
      { key: 'commission-config', label: 'Commission Configuration' },
      { key: 'general-settings', label: 'General Settings' },
      { key: 'activity-logs', label: 'Activity Logs' },
    ],
  },
  {
    id: 'disputes',
    num: '09',
    label: 'Dispute & Resolution Centre',
    items: [
      { key: 'disputes-all', label: 'All Disputes' },
      { key: 'disputes-customer', label: 'Customer Complaints' },
      { key: 'disputes-expert', label: 'Expert Complaints' },
      { key: 'disputes-payment', label: 'Payment Disputes' },
      { key: 'disputes-quality', label: 'Service Quality Issues' },
      { key: 'disputes-noshow', label: 'No-show Reports' },
      { key: 'disputes-refunds', label: 'Refund Requests' },
      { key: 'disputes-investigation', label: 'Under Investigation' },
      { key: 'disputes-resolved', label: 'Resolved Cases' },
      { key: 'disputes-escalated', label: 'Escalated Cases' },
      { key: 'disputes-history', label: 'Resolution History' },
    ],
  },
  {
    id: 'demand-analytics',
    num: '10',
    label: 'Demand & Coverage Analytics',
    items: [
      { key: 'demand-overview', label: 'Demand Overview' },
      { key: 'demand-expertise', label: 'Most Searched Expertise' },
      { key: 'demand-services', label: 'Most Booked Services' },
      { key: 'demand-unfulfilled', label: 'Unfulfilled Service Requests' },
      { key: 'demand-localities', label: 'Locality-wise Demand' },
      { key: 'demand-availability', label: 'Expert Availability by Location' },
      { key: 'demand-gaps', label: 'Service Coverage Gaps' },
      { key: 'demand-search-trends', label: 'Customer Search Trends' },
      { key: 'demand-category-perf', label: 'Category Performance' },
      { key: 'demand-city-expansion', label: 'City Expansion Insights' },
    ],
  },
];

export type PricingModel =
  | 'Fixed'
  | 'Hourly'
  | 'Per-Session'
  | 'Package'
  | 'Starting Price'
  | 'Custom Quotation';

export type BookingModel =
  | 'Scheduled Appointment'
  | 'Instant Request'
  | 'Quotation Request'
  | 'Recurring Booking'
  | 'Package Booking';

export type DeliveryMode =
  | 'Online'
  | 'At Provider Location'
  | 'At Customer Location';

export type BookingStatus =
  | 'Requested'
  | 'Awaiting Provider Response'
  | 'Confirmed'
  | 'In Progress'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled'
  | 'Rescheduled'
  | 'No-show'
  | 'Disputed';

export type PaymentStatus =
  | 'Unpaid'
  | 'Pending'
  | 'Collected'
  | 'Partially Refunded'
  | 'Refunded';

export type DateFilterPreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this-month'
  | 'prev-month'
  | 'custom';

export interface Customer {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  locality: string;
  pincode: string;
  registeredAt: string;
  totalBookings: number;
  paymentRefLast: string;
  reviewsCount: number;
  accountStatus: 'Active' | 'Restricted';
  restrictionReason?: string;
}

export interface VerificationHistoryEntry {
  date: string;
  reviewer: string;
  decision: string;
  reason: string;
}

export interface VerificationDocumentItem {
  id: string;
  label: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256?: string;
  secureUrl?: string;
  kind: 'photo' | 'document';
  previewUrl: string;
  uploadedAt: string;
}

export interface Provider {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  selectedCategories?: Array<{
    id: string;
    name: string;
    providerPrice?: number;
    defaultPrice: number;
    commissionPct?: number;
    customerPrice?: number;
  }>;
  servicePrice?: number;
  expertiseArea: string;
  qualifications: string;
  educationalQualification?: {
    degree: string;
    institution: string;
    graduationYear: string;
    registrationNo: string;
  };
  profilePhotoUrl?: string;
  verificationDocuments?: VerificationDocumentItem[];
  experienceYears: number;
  city: string;
  serviceableLocalities: string[];
  documentsSubmitted: string[];
  categoryRequirementNote: string;
  verificationStatus: 'Pending' | 'Under Review' | 'Correction Required' | 'Approved' | 'Rejected';
  verificationHistory: VerificationHistoryEntry[];
  accountStatus: 'Active' | 'Inactive' | 'Restricted';
  restrictionReason?: string;
  rating: number;
  reviewsCount: number;
  totalEarnings: number;
  pendingPayout: number;
  availability: {
    workingDays: string;
    hours: string;
    slotMins: number;
    blockedDates: string;
  };
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string;
  verificationRequirement: string;
  commissionPct: number;
  defaultPrice: number;
  order: number;
  active: boolean;
}

export interface ExpertiseArea {
  id: string;
  categoryId?: string;
  categoryName: string;
  name: string;
  description?: string;
  iconOrImage?: string;
  displayOrder?: number;
  qualificationField: string;
  active: boolean;
  customerVisible?: boolean;
  archived?: boolean;
  createdAt?: string;
}

export interface ServiceListing {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  expertiseArea: string;
  providerId: string;
  providerName: string;
  pricingModel: PricingModel;
  providerPrice: number;
  sessionCount: number;
  durationMins: number;
  travelCharge: number;
  commissionPct: number;
  customerPrice: number;
  bookingModels: BookingModel[];
  deliveryModes: DeliveryMode[];
  cancellationPolicy: string;
  locations: string[];
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  published: boolean;
}

export interface Booking {
  id: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  providerId: string;
  providerName: string;
  serviceId: string;
  serviceName: string;
  category: string;
  bookingModel: BookingModel;
  deliveryMode: DeliveryMode;
  date: string;
  time: string;
  durationMins: number;
  locationOrMeeting: string;
  locality: string;
  quotedPrice?: number;
  finalPrice: number;
  quotationStatus?: 'Requirement Submitted' | 'Quote Sent' | 'Customer Accepted' | 'Customer Declined';
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  isToday: boolean;
  adminNotes: string;
  disputeReason?: string;
}

export interface Transaction {
  id: string;
  txnId: string;
  bookingId: string;
  customerName: string;
  providerName: string;
  grossAmount: number;
  collectedAmount: number;
  commissionAmount: number;
  providerPayable: number;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking' | 'Wallet';
  gatewayRef: string;
  status: 'Collected' | 'Pending' | 'Failed' | 'Refunded';
  date: string;
}

export interface RefundRequest {
  id: string;
  refundId: string;
  bookingId: string;
  txnId: string;
  customerName: string;
  amount: number;
  reason: string;
  status: 'Pending Approval' | 'Approved' | 'Processed' | 'Rejected';
  date: string;
}

export interface ProviderPayout {
  id: string;
  payoutId: string;
  providerName: string;
  period: string;
  grossEarnings: number;
  commissionDeducted: number;
  refundAdjustments: number;
  payableAmount: number;
  status: 'Pending' | 'Processed';
}

export interface SupportTicket {
  id: string;
  ticketId: string;
  kind: 'Support Ticket' | 'Customer Complaint' | 'Provider Support';
  requester: string;
  relatedBookingId?: string;
  category: string;
  subject: string;
  priority: 'High' | 'Medium' | 'Low';
  assignedAdmin: string;
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  internalNotes: string;
  createdAt: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  trigger: string;
  channel: 'In-App + SMS' | 'Email + In-App' | 'SMS + Email';
  englishBody: string;
  tamilBody: string;
  active: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  audience: 'All Users' | 'Customers' | 'Providers';
  targetCity: string;
  body: string;
  status: 'Published' | 'Scheduled';
  date: string;
}

export interface ReviewItem {
  id: string;
  bookingId?: string;
  customerName: string;
  providerName: string;
  serviceName: string;
  rating: number;
  comment: string;
  date: string;
  flagged: boolean;
  status: 'Published' | 'Hidden';
  moderationReason?: string;
}

export interface CustomerNotificationItem {
  id: string;
  title: string;
  message: string;
  targetSegment: 'All Customers' | 'New Customers' | 'Active Customers' | 'Inactive Customers';
  type: 'Announcement' | 'Booking' | 'Promotion' | 'System';
  destination: string;
  deliveryStatus: 'Delivered' | 'Scheduled' | 'Failed';
  date: string;
  read: boolean;
}

export interface CityServiceArea {
  id: string;
  city: string;
  state: string;
  locality: string;
  pincode: string;
  onlineEligible: boolean;
  customerLocationEligible: boolean;
  travelCharge: number;
  providersCount: number;
  active: boolean;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: 'Active' | 'Inactive';
  lastLogin: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  role: AdminRole;
  action: string;
  relatedRecord: string;
  previousValue: string;
  newValue: string;
  reason: string;
}

export interface PlatformPolicies {
  platformName: string;
  primaryCity: string;
  currency: string;
  defaultCommissionPct: number;
  leadTimeHours: number;
  cancellationWindowHours: number;
  rescheduleWindowHours: number;
  providerResponseDeadlineHours: number;
  slotReservationExpiryMins: number;
  noShowPenaltyPct: number;
  paymentGatewayMode: 'Razorpay Test Mode' | 'Manual / Offline';
  supportedMethods: string[];
  payoutCycle: string;
}
