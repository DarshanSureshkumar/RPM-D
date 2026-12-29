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
  | 'Cancelled'
  | 'Rescheduled';

export type PaymentStatus =
  | 'Unpaid'
  | 'Pending'
  | 'Collected'
  | 'Refunded';

export interface CityLocality {
  id: string;
  city: string;
  state: string;
  locality: string;
  pincode: string;
  customerLocationEligible: boolean;
  travelCharge: number;
  active: boolean;
}

export interface ServiceCategory {
  id: string;
  name: string;
  shortTag: string;
  description: string;
  expertiseAreas: string[];
}

export interface PublicExpert {
  id: string;
  name: string;
  initials: string;
  title: string;
  verified: boolean; // Public badge only; never expose private verification docs
  profilePhotoUrl?: string; // Public approved photo only
  category: string;
  expertiseAreas: string[];
  qualifications: string;
  experienceYears: number;
  bio: string;
  languages: string[];
  rating: number;
  reviewsCount: number;
  serviceableLocalities: string[];
  providerLocation: string;
  deliveryModes: DeliveryMode[];
  availabilitySummary: string;
  startingPrice: number;
  recommended?: boolean;
}

export interface ServiceOffering {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  expertiseArea: string;
  expertId: string;
  expertName: string;
  pricingModel: PricingModel;
  price: number;
  sessionCount: number;
  durationMins: number;
  travelCharge: number;
  bookingModels: BookingModel[];
  deliveryModes: DeliveryMode[];
  availableDates: string[];
  availableSlots: string[];
  locations: string[];
  cancellationPolicy: string;
  rating: number;
  reviewsCount?: number;
  featured?: boolean;
}

export interface CustomerBooking {
  id: string;
  bookingId: string;
  serviceId: string;
  serviceName: string;
  category: string;
  expertId: string;
  expertName: string;
  bookingModel: BookingModel;
  deliveryMode: DeliveryMode;
  date: string;
  time: string;
  durationMins: number;
  locationOrMeeting: string;
  requirementText?: string;
  quotedAmount?: number;
  providerQuoteMessage?: string;
  quoteValidUntil?: string;
  quotationStatus?: 'Requirement Submitted' | 'Quote Received' | 'Accepted' | 'Declined';
  totalAmount: number;
  paymentMethod?: string;
  txnRef?: string;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  cancellationPolicy: string;
  statusHistory: { date: string; status: string; note: string }[];
  originalDate?: string;
  originalTime?: string;
  reschedulingFee?: number;
  rescheduleHistory?: {
    rescheduledAt: string;
    fromDate: string;
    fromTime: string;
    toDate: string;
    toTime: string;
    fee: number;
    reason: string;
  }[];
  reviewed?: boolean;
  customerRating?: number;
  customerComplaint?: string;
  processCompleted?: boolean;
}

export interface SavedAddress {
  id: string;
  label: string;
  line1: string;
  locality: string;
  city: string;
  pincode: string;
  isDefault: boolean;
}

export interface NotificationItem {
  id: string;
  category: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
}

export interface ReviewItem {
  id: string;
  serviceId: string;
  expertId: string;
  customerName: string;
  rating: number;
  comment: string;
  date: string;
}

export interface SupportTicket {
  id: string;
  ticketId: string;
  category: string;
  relatedBookingId?: string;
  subject: string;
  description: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  reply: string;
  createdAt: string;
}
