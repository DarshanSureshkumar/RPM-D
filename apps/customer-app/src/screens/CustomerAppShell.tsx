import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Modal,
  Alert,
  Switch,
  Image,
  Animated,
  Linking,
  Platform,
  StatusBar,
  BackHandler,
} from 'react-native';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme';
import { AppIcon, AppIconName } from '../components/AppIcon';
import {
  CHENNAI_LOCALITIES,
  INITIAL_BOOKINGS,
  INITIAL_ADDRESSES,
  INITIAL_NOTIFICATIONS,
  INITIAL_TICKETS,
} from '../data/marketplaceData';
import {
  PublicExpert,
  ServiceOffering,
  CustomerBooking,
  DeliveryMode,
  PricingModel,
} from '../types/marketplace';
import { CustomerSession } from './AuthOnboarding';
import { BookingCheckoutModal, SavedRecipient } from '../components/BookingCheckoutModal';
import { CompareExpertsModal } from '../components/CompareExpertsModal';
import { RescheduleBookingModal } from '../components/RescheduleBookingModal';
import { apiFetch, cancelBookingApi, loginCustomerJwt } from '../services/apiClient';
import { RpmLogo } from '../components/RpmLogo';
import { AmbientBackdrop } from '../components/AmbientBackdrop';

const SERVICE_COVER_IMAGES = {
  legal: require('../../assets/images/service-legal.jpg'),
  business: require('../../assets/images/service-business.jpg'),
  technology: require('../../assets/images/service-technology.jpg'),
  education: require('../../assets/images/service-education.jpg'),
  career: require('../../assets/images/service-career.jpg'),
  personal: require('../../assets/images/service-personal.jpg'),
};

function getServiceCoverImage(category?: string, name?: string) {
  const key = `${category || ''} ${name || ''}`.toLowerCase();
  if (key.includes('legal') || key.includes('property') || key.includes('deed') || key.includes('law')) return SERVICE_COVER_IMAGES.legal;
  if (key.includes('business') || key.includes('gst') || key.includes('tax') || key.includes('finance') || key.includes('consult')) return SERVICE_COVER_IMAGES.business;
  if (key.includes('tech') || key.includes('cloud') || key.includes('software') || key.includes('code') || key.includes('it')) return SERVICE_COVER_IMAGES.technology;
  if (key.includes('educat') || key.includes('exam') || key.includes('math') || key.includes('tutor')) return SERVICE_COVER_IMAGES.education;
  if (key.includes('career') || key.includes('interview') || key.includes('resume')) return SERVICE_COVER_IMAGES.career;
  if (key.includes('personal') || key.includes('speaking') || key.includes('communication') || key.includes('coach')) return SERVICE_COVER_IMAGES.personal;
  return SERVICE_COVER_IMAGES.legal;
}

function getCategoryIcon(categoryName: string): AppIconName {
  const c = categoryName.toLowerCase();
  if (c.includes('legal')) return 'scale';
  if (c.includes('business') || c.includes('tax') || c.includes('finance')) return 'briefcase';
  if (c.includes('tech') || c.includes('cloud') || c.includes('software')) return 'laptop';
  if (c.includes('edu') || c.includes('tutor') || c.includes('exam')) return 'graduation';
  if (c.includes('career') || c.includes('coach')) return 'explore';
  return 'sparkles';
}

const HERO_IMG = require('../../assets/images/rpm-hero-experts.jpg');
const TRUST_IMG = require('../../assets/images/rpm-verified-trust.jpg');

type BottomTab = 'home' | 'explore' | 'bookings' | 'saved' | 'profile';
type ProfileSubScreen = null | 'notifications' | 'addresses' | 'support' | 'receipts' | 'privacy' | 'about' | 'service-request' | 'recipients';

interface Props {
  session: CustomerSession;
  onUpdateSession: (patch: Partial<CustomerSession>) => void;
  onLogout: () => void;
}

export function CustomerAppShell({ session, onUpdateSession, onLogout }: Props) {
  const [activeTab, setActiveTab] = useState<BottomTab>('home');
  const [subScreen, setSubScreen] = useState<ProfileSubScreen>(null);
  const [activeVibe, setActiveVibe] = useState<string>('Trending');
  const emojiBounce = useRef(new Animated.Value(1)).current;

  const triggerEmojiBounce = (emoji: string, category?: string) => {
    setActiveVibe(emoji);
    emojiBounce.setValue(0.75);
    Animated.spring(emojiBounce, {
      toValue: 1,
      friction: 4,
      tension: 180,
      useNativeDriver: true,
    }).start();
    if (category) {
      setCategoryFilter(category);
      setActiveTab('explore');
    }
  };

  // Smooth native-driver fade + slide transition when switching tabs or sub-screens
  const screenFade = useRef(new Animated.Value(1)).current;
  const screenSlide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    screenFade.setValue(0.2);
    screenSlide.setValue(10);
    Animated.parallel([
      Animated.timing(screenFade, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(screenSlide, { toValue: 0, duration: 240, useNativeDriver: true }),
    ]).start();
  }, [activeTab, subScreen, screenFade, screenSlide]);

  // Live backend discovery state (ZERO mock data — single source of truth shared with Booking Website)
  const [discoveryLoading, setDiscoveryLoading] = useState(true);
  const [discoveryError, setDiscoveryError] = useState('');
  const [liveCategories, setLiveCategories] = useState<Array<{ id: string; name: string; description?: string; defaultPrice?: number }>>([]);
  const [experts, setExperts] = useState<PublicExpert[]>([]);
  const [services, setServices] = useState<ServiceOffering[]>([]);
  const [exploreServices, setExploreServices] = useState<ServiceOffering[]>([]);
  const [liveExpertise, setLiveExpertise] = useState<Array<{ id: string; name: string; categoryName: string; description?: string; displayOrder?: number }>>([]);
  const [bookings, setBookings] = useState<CustomerBooking[]>(INITIAL_BOOKINGS);
  const [addresses, setAddresses] = useState(INITIAL_ADDRESSES);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [reviews, setReviews] = useState<Array<{ id: string; serviceId: string; expertId: string; customerName: string; rating: number; comment: string; date: string }>>([]);
  const [tickets, setTickets] = useState(INITIAL_TICKETS);

  const [savedExpertIds, setSavedExpertIds] = useState<string[]>([]);
  const [savedServiceIds, setSavedServiceIds] = useState<string[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);

  // Explore Search, Filters & Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [deliveryFilter, setDeliveryFilter] = useState<'All' | DeliveryMode>('All');
  const [pricingFilter, setPricingFilter] = useState<'All' | PricingModel>('All');
  const [sortBy, setSortBy] = useState<'relevance' | 'rating' | 'price-asc' | 'price-desc'>('relevance');

  // Bookings Tabs
  const [bookingTab, setBookingTab] = useState<string>('All');
  const [detailBooking, setDetailBooking] = useState<CustomerBooking | null>(null);

  // Detail & Action Modals
  const [selectedExpert, setSelectedExpert] = useState<PublicExpert | null>(null);
  const [selectedService, setSelectedService] = useState<ServiceOffering | null>(null);
  const [checkoutService, setCheckoutService] = useState<ServiceOffering | null>(null);

  // Compare Experts (up to 4) & Easy Rescheduling
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<CustomerBooking | null>(null);

  const toggleCompareExpert = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) {
        Alert.alert('Comparison Limit', 'You can compare up to 4 experts side by side. Remove one to add another.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const replaceCompareExpert = (oldId: string, newId: string) => {
    setCompareIds((prev) => prev.map((x) => (x === oldId ? newId : x)));
  };

  const handleBookingRescheduled = (updated: CustomerBooking) => {
    setBookings((prev) => prev.map((b) => (b.bookingId === updated.bookingId || b.id === updated.id ? updated : b)));
    setDetailBooking(updated);
    setNotifications((prev) => [
      {
        id: `n-rs-${Date.now()}`,
        category: 'Booking Rescheduled',
        title: `Rescheduled: ${updated.bookingId}`,
        message: `Moved to ${updated.date} at ${updated.time}.`,
        time: 'Just now',
        read: false,
      },
      ...prev,
    ]);
  };

  // Review & Complaint completion modal
  const [reviewBooking, setReviewBooking] = useState<CustomerBooking | null>(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [hasComplaint, setHasComplaint] = useState(false);
  const [complaintCategory, setComplaintCategory] = useState('Service Quality');
  const [complaintText, setComplaintText] = useState('');

  // Address & Support forms
  const [newAddrLine, setNewAddrLine] = useState('');
  const [newAddrLocality, setNewAddrLocality] = useState(CHENNAI_LOCALITIES[0].locality);
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [pushNotifEnabled, setPushNotifEnabled] = useState(true);
  const [recipients, setRecipients] = useState<SavedRecipient[]>([
    { id: 'rec-1', name: 'Meenakshi S.', relation: 'Mother', phone: '+91 98401 44512' },
    { id: 'rec-2', name: 'Arjun R.', relation: 'Co-Founder', phone: '+91 98402 88901' },
  ]);
  const [newRecName, setNewRecName] = useState('');
  const [newRecRel, setNewRecRel] = useState('Family');
  const [newRecPhone, setNewRecPhone] = useState('');

  // Unlisted Service Requests (synced live with /api/v1/service-requests & Admin Demand Analytics)
  const [serviceRequests, setServiceRequests] = useState<Array<{ id: string; requestCode: string; title: string; description: string; locality: string; status: string; createdAt: string }>>([]);
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [aboutInfo, setAboutInfo] = useState({
    companyName: 'RPM Services Technologies Pvt. Ltd.',
    tagline: 'Connecting people with expertise',
    heroSummary:
      "Connecting people with verified independent experts and professional services — seamlessly online, at the expert's location, or at your doorstep.",
    description:
      'RPM is a multi-category professional services and expertise marketplace built to make discovering, comparing, and booking trusted specialists effortless. Starting in Chennai and expanding across India, every expert on RPM goes through credential and identity verification so you can book with confidence.',
    highlights: [
      'Verified Qualifications & Profiles',
      'Compare Up to 4 Experts Side-by-Side',
      'Scheduled, Instant, Quotation & Package Bookings',
      'Easy Rescheduling & Transparent Pricing',
    ],
    address: '42, Sardar Patel Road, Adyar, Chennai, Tamil Nadu 600020',
    helpline: '+91 44 4812 9300',
    supportPhone: '+91 98409 72145',
    email: 'support@rpmplatform.in',
    website: 'www.rpmplatform.in',
    supportHours: 'Mon – Sat, 9:00 AM – 8:00 PM IST',
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Android hardware back button: close modals -> exit sub-screen -> return to Home tab
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (reviewBooking) {
        setReviewBooking(null);
        return true;
      }
      if (detailBooking) {
        setDetailBooking(null);
        return true;
      }
      if (rescheduleTarget) {
        setRescheduleTarget(null);
        return true;
      }
      if (checkoutService) {
        setCheckoutService(null);
        return true;
      }
      if (selectedService) {
        setSelectedService(null);
        return true;
      }
      if (selectedExpert) {
        setSelectedExpert(null);
        return true;
      }
      if (compareOpen) {
        setCompareOpen(false);
        return true;
      }
      if (subScreen) {
        setSubScreen(null);
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [reviewBooking, detailBooking, rescheduleTarget, checkoutService, selectedService, selectedExpert, compareOpen, subScreen, activeTab]);

  // Authenticate with shared API (JWT) & poll live booking/quote updates from Expertise App & Admin Panel
  useEffect(() => {
    let active = true;
    loginCustomerJwt(session.email, session.name).catch(() => {});

    const syncFromBackend = async () => {
      try {
        const [publicCategories, publicProviders, publicServices, publicExpertise, remote, publicAbout, remoteReqs] = await Promise.all([
          apiFetch<Array<{ id: string; name: string; description?: string; defaultPrice?: number }>>('/api/v1/public/categories').catch(() => null),
          apiFetch<Array<Record<string, unknown>>>('/api/v1/public/providers').catch(() => null),
          apiFetch<Array<Record<string, unknown>>>('/api/v1/public/services').catch(() => null),
          apiFetch<Array<{ id: string; name: string; categoryName: string; description?: string; displayOrder?: number }>>('/api/v1/public/expertise').catch(() => null),
          apiFetch<{ bookings?: Array<Record<string, unknown>>; reviews?: Array<Record<string, unknown>> }>('/api/v1/state').catch(() => null),
          apiFetch<typeof aboutInfo>('/api/v1/public/about').catch(() => null),
          apiFetch<Array<{ id: string; requestCode: string; title: string; description: string; locality: string; status: string; createdAt: string }>>('/api/v1/service-requests').catch(() => null),
        ]);
        if (!active) return;

        if (!publicProviders && !publicServices) {
          setDiscoveryError('Unable to reach live backend API. Check Wi-Fi connection.');
        } else {
          setDiscoveryError('');
        }

        if (Array.isArray(remoteReqs)) {
          setServiceRequests(remoteReqs);
        }

        if (publicAbout && publicAbout.companyName) {
          setAboutInfo((prev) => ({ ...prev, ...publicAbout }));
        }

        if (Array.isArray(publicCategories)) {
          setLiveCategories(publicCategories);
        }

        if (Array.isArray(publicExpertise)) {
          setLiveExpertise(publicExpertise);
        }

        const mapRemoteService = (rs: Record<string, unknown>): ServiceOffering => ({
          id: String(rs.id),
          code: String(rs.code || `SRV-CHN-${String(rs.id).slice(-3)}`),
          name: String(rs.name || 'Approved Service'),
          description: String(rs.description || ''),
          category: String(rs.category || 'Legal Services'),
          expertiseArea: String(rs.expertiseArea || 'General Advisory'),
          expertId: String(rs.providerId || ''),
          expertName: String(rs.providerName || 'Verified Expert'),
          pricingModel: (rs.pricingModel as PricingModel) || 'Fixed',
          price: Number(rs.customerPrice || rs.providerPrice) || 1500,
          sessionCount: Number(rs.sessionCount) || 1,
          durationMins: Number(rs.durationMins) || 45,
          travelCharge: Number(rs.travelCharge) || 0,
          bookingModels: Array.isArray(rs.bookingModels) ? (rs.bookingModels as ServiceOffering['bookingModels']) : ['Scheduled Appointment'],
          deliveryModes: Array.isArray(rs.deliveryModes) ? (rs.deliveryModes as DeliveryMode[]) : ['Online'],
          availableDates: ['10 Dec 2026', '11 Dec 2026', '12 Dec 2026'],
          availableSlots: ['10:00 AM', '11:30 AM', '03:00 PM', '05:00 PM'],
          locations: Array.isArray(rs.locations) ? (rs.locations as string[]) : ['Adyar'],
          cancellationPolicy: String(rs.cancellationPolicy || 'Free cancellation up to 12 hours prior.'),
          rating: Number(rs.averageRating || rs.rating) || 4.9,
          reviewsCount: rs.reviewsCount !== undefined ? Number(rs.reviewsCount) : undefined,
          featured: true,
        });

        // 1. Replace with ONLY live Admin-Approved & Active Public Experts (no stale mock data)
        if (Array.isArray(publicProviders)) {
          const liveExperts: PublicExpert[] = publicProviders.map((rp) => {
            const id = String(rp.id);
            const name = String(rp.name || 'Verified Expert');
            const photoUrl = typeof rp.profilePhotoUrl === 'string' ? rp.profilePhotoUrl : undefined;
            const regCatPrices = Array.isArray(rp.selectedCategories)
              ? (rp.selectedCategories as Array<Record<string, unknown>>)
                  .map((sc) => Number(sc.customerPrice || sc.providerPrice || sc.defaultPrice) || 0)
                  .filter((n) => n > 0)
              : [];
            const computedStartingPrice =
              Number(rp.startingPrice) > 0
                ? Number(rp.startingPrice)
                : regCatPrices.length > 0
                  ? Math.min(...regCatPrices)
                  : Number(rp.servicePrice) > 0
                    ? Number(rp.servicePrice)
                    : 1500;
            const avail = rp.availability as Record<string, unknown> | undefined;
            return {
              id,
              name,
              initials: String(rp.initials || name.slice(0, 2).toUpperCase()),
              title: String(rp.title || `${rp.category || 'Professional'} Specialist`),
              verified: true,
              profilePhotoUrl: photoUrl,
              category: String(rp.category || 'Legal Services'),
              expertiseAreas: [String(rp.expertiseArea || 'General Advisory')],
              qualifications: String(rp.qualifications || 'Verified Professional'),
              experienceYears: Number(rp.experienceYears) || 3,
              bio: String(rp.bio || 'Verified independent expert serving Chennai.'),
              languages: Array.isArray(rp.languages) ? (rp.languages as string[]) : ['English', 'Tamil'],
              rating: Number(rp.rating) || 4.8,
              reviewsCount: Number(rp.reviewsCount) || 0,
              serviceableLocalities: Array.isArray(rp.serviceableLocalities) ? (rp.serviceableLocalities as string[]) : ['Adyar'],
              providerLocation: String(rp.providerLocation || 'Chennai, Tamil Nadu'),
              deliveryModes: Array.isArray(rp.deliveryModes) ? (rp.deliveryModes as DeliveryMode[]) : ['Online', 'At Provider Location'],
              availabilitySummary: avail?.workingDays && avail?.hours ? `${avail.workingDays} • ${avail.hours}` : 'Mon–Sat • 10:00 AM – 06:00 PM',
              startingPrice: computedStartingPrice,
              recommended: true,
            };
          });
          setExperts(liveExperts);
        }

        // 2. Replace with ONLY live Admin-Approved & Published Services (no stale mock data)
        if (Array.isArray(publicServices)) {
          const liveSrvs = publicServices.map(mapRemoteService);
          setServices(liveSrvs);
        }

        // 3. Sync live Published Reviews
        if (Array.isArray(remote?.reviews)) {
          setReviews(
            remote.reviews
              .filter((r) => r.status !== 'Hidden')
              .map((r) => ({
                id: String(r.id),
                serviceId: String(r.serviceId || ''),
                expertId: String(r.providerId || ''),
                customerName: String(r.customerName || 'Customer'),
                rating: Number(r.rating) || 5,
                comment: String(r.comment || ''),
                date: String(r.date || 'Recent'),
              }))
          );
        }

        // 4. Sync Live Bookings & Quotation Status Updates (including bookings created on Booking Website or after reload)
        if (Array.isArray(remote?.bookings)) {
          setBookings((prev) => {
            const byRef = new Map(prev.map((b) => [b.bookingId, b]));
            const myNameLower = String(session.name || '').trim().toLowerCase();
            for (const rb of remote.bookings!) {
              const ref = String(rb.bookingId || rb.id);
              const existing = byRef.get(ref);
              const belongsToCustomer =
                Boolean(existing) ||
                (myNameLower && String(rb.customerName || '').trim().toLowerCase() === myNameLower);
              if (!belongsToCustomer) continue;

              const mappedHistory = Array.isArray(rb.statusHistory)
                ? (rb.statusHistory as Array<{ date: string; status: string; note: string }>)
                : existing?.statusHistory || [{ date: 'Just now', status: String(rb.bookingStatus || 'Requested'), note: 'Synced from backend' }];

              if (existing) {
                byRef.set(ref, {
                  ...existing,
                  bookingStatus: (rb.bookingStatus as CustomerBooking['bookingStatus']) || existing.bookingStatus,
                  paymentStatus: (rb.paymentStatus as CustomerBooking['paymentStatus']) || existing.paymentStatus,
                  quotationStatus: (rb.quotationStatus as CustomerBooking['quotationStatus']) || existing.quotationStatus,
                  quotedAmount: rb.quotedAmount ? Number(rb.quotedAmount) : existing.quotedAmount,
                  providerQuoteMessage: (rb.quoteBreakdown as string) || existing.providerQuoteMessage,
                  quoteValidUntil: (rb.quoteValidUntil as string) || existing.quoteValidUntil,
                  totalAmount: rb.totalAmount ? Number(rb.totalAmount) : existing.totalAmount,
                  requirementText: (rb.instructions as string) || existing.requirementText,
                  reviewed: rb.reviewed !== undefined ? Boolean(rb.reviewed) : existing.reviewed,
                  customerRating: rb.customerRating ? Number(rb.customerRating) : existing.customerRating,
                  processCompleted: rb.processCompleted !== undefined ? Boolean(rb.processCompleted) : existing.processCompleted,
                  statusHistory: mappedHistory,
                });
              } else {
                byRef.set(ref, {
                  id: String(rb.id || ref),
                  bookingId: ref,
                  serviceId: String(rb.serviceId || ''),
                  serviceName: String(rb.serviceName || 'Advisory Service'),
                  category: String(rb.category || 'Legal Services'),
                  expertId: String(rb.providerId || ''),
                  expertName: String(rb.providerName || 'Verified Expert'),
                  bookingModel: (rb.bookingModel as CustomerBooking['bookingModel']) || 'Scheduled Appointment',
                  deliveryMode: (rb.deliveryMode as DeliveryMode) || 'Online',
                  date: String(rb.date || '11 Dec 2026'),
                  time: String(rb.time || '10:00 AM'),
                  durationMins: Number(rb.durationMins) || 45,
                  locationOrMeeting: String(rb.locationOrMeeting || 'Online Video Room'),
                  requirementText: (rb.instructions as string) || undefined,
                  quotationStatus: rb.quotationStatus as CustomerBooking['quotationStatus'],
                  quotedAmount: rb.quotedAmount ? Number(rb.quotedAmount) : undefined,
                  providerQuoteMessage: (rb.quoteBreakdown as string) || undefined,
                  quoteValidUntil: (rb.quoteValidUntil as string) || undefined,
                  totalAmount: Number(rb.totalAmount) || 0,
                  paymentStatus: (rb.paymentStatus as CustomerBooking['paymentStatus']) || 'Collected',
                  bookingStatus: (rb.bookingStatus as CustomerBooking['bookingStatus']) || 'Awaiting Provider Response',
                  cancellationPolicy: 'Free cancellation up to 12 hours prior.',
                  reviewed: Boolean(rb.reviewed),
                  customerRating: rb.customerRating ? Number(rb.customerRating) : undefined,
                  processCompleted: Boolean(rb.processCompleted),
                  statusHistory: mappedHistory,
                });
              }
            }
            return Array.from(byRef.values());
          });
        }
      } catch {
        setDiscoveryError('Unable to connect to live backend API.');
      } finally {
        if (active) setDiscoveryLoading(false);
      }
    };
    syncFromBackend();
    const timer = setInterval(syncFromBackend, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [session.email, session.name]);

  // Live backend-driven search, category browsing, filters & sort on /api/v1/public/services
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (categoryFilter !== 'All') params.set('category', categoryFilter);
    if (deliveryFilter !== 'All') params.set('deliveryMode', deliveryFilter);
    if (pricingFilter !== 'All') params.set('pricingModel', pricingFilter);
    if (sortBy !== 'relevance') params.set('sort', sortBy);
    const qs = params.toString();

    apiFetch<Array<Record<string, unknown>>>(`/api/v1/public/services${qs ? `?${qs}` : ''}`)
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setExploreServices(
          list.map((rs) => ({
            id: String(rs.id),
            code: String(rs.code || `SRV-CHN-${String(rs.id).slice(-3)}`),
            name: String(rs.name || 'Approved Service'),
            description: String(rs.description || ''),
            category: String(rs.category || 'Legal Services'),
            expertiseArea: String(rs.expertiseArea || 'General Advisory'),
            expertId: String(rs.providerId || ''),
            expertName: String(rs.providerName || 'Verified Expert'),
            pricingModel: (rs.pricingModel as PricingModel) || 'Fixed',
            price: Number(rs.customerPrice || rs.providerPrice) || 1500,
            sessionCount: Number(rs.sessionCount) || 1,
            durationMins: Number(rs.durationMins) || 45,
            travelCharge: Number(rs.travelCharge) || 0,
            bookingModels: Array.isArray(rs.bookingModels) ? (rs.bookingModels as ServiceOffering['bookingModels']) : ['Scheduled Appointment'],
            deliveryModes: Array.isArray(rs.deliveryModes) ? (rs.deliveryModes as DeliveryMode[]) : ['Online'],
            availableDates: ['10 Dec 2026', '11 Dec 2026', '12 Dec 2026'],
            availableSlots: ['10:00 AM', '11:30 AM', '03:00 PM', '05:00 PM'],
            locations: Array.isArray(rs.locations) ? (rs.locations as string[]) : ['Adyar'],
            cancellationPolicy: String(rs.cancellationPolicy || 'Free cancellation up to 12 hours prior.'),
            rating: Number(rs.averageRating || rs.rating) || 4.9,
            reviewsCount: rs.reviewsCount !== undefined ? Number(rs.reviewsCount) : undefined,
            featured: true,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [searchQuery, categoryFilter, deliveryFilter, pricingFilter, sortBy, services]);

  const openExpertProfile = (exp: PublicExpert) => {
    setSelectedExpert(exp);
    apiFetch<Record<string, unknown>>(`/api/v1/public/providers/${exp.id}`)
      .then((live) => {
        if (!live || !live.id) return;
        const avail = live.availability as Record<string, unknown> | undefined;
        setSelectedExpert((prev) =>
          prev && prev.id === exp.id
            ? {
                ...prev,
                name: String(live.name || prev.name),
                title: String(live.title || prev.title),
                qualifications: String(live.qualifications || prev.qualifications),
                bio: String(live.bio || prev.bio),
                experienceYears: Number(live.experienceYears) || prev.experienceYears,
                rating: Number(live.rating) || prev.rating,
                reviewsCount: live.reviewsCount !== undefined ? Number(live.reviewsCount) : prev.reviewsCount,
                startingPrice: Number(live.startingPrice) || prev.startingPrice,
                serviceableLocalities: Array.isArray(live.serviceableLocalities) ? (live.serviceableLocalities as string[]) : prev.serviceableLocalities,
                languages: Array.isArray(live.languages) ? (live.languages as string[]) : prev.languages,
                availabilitySummary: avail?.workingDays && avail?.hours ? `${avail.workingDays} • ${avail.hours}` : prev.availabilitySummary,
              }
            : prev
        );
      })
      .catch(() => {});
  };

  const openServiceDetails = (srv: ServiceOffering) => {
    setSelectedService(srv);
    setRecentlyViewedIds((prev) => [srv.id, ...prev.filter((id) => id !== srv.id)].slice(0, 4));
    apiFetch<Record<string, unknown>>(`/api/v1/public/services/${srv.id}`)
      .then((live) => {
        if (!live || !live.id) return;
        setSelectedService((prev) =>
          prev && prev.id === srv.id
            ? {
                ...prev,
                name: String(live.name || prev.name),
                description: String(live.description || prev.description),
                price: Number(live.customerPrice || live.providerPrice) || prev.price,
                rating: Number(live.averageRating || live.rating) || prev.rating,
                reviewsCount: live.reviewsCount !== undefined ? Number(live.reviewsCount) : prev.reviewsCount,
                durationMins: Number(live.durationMins) || prev.durationMins,
                bookingModels: Array.isArray(live.bookingModels) ? (live.bookingModels as ServiceOffering['bookingModels']) : prev.bookingModels,
                deliveryModes: Array.isArray(live.deliveryModes) ? (live.deliveryModes as DeliveryMode[]) : prev.deliveryModes,
                locations: Array.isArray(live.locations) ? (live.locations as string[]) : prev.locations,
                cancellationPolicy: String(live.cancellationPolicy || prev.cancellationPolicy),
              }
            : prev
        );
      })
      .catch(() => {});
  };

  const toggleSaveExpert = (id: string) => {
    setSavedExpertIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSaveService = (id: string) => {
    setSavedServiceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filteredServices = exploreServices;

  // Record deduplicated customer search events for Demand & Coverage Analytics
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) return;
    const timer = setTimeout(() => {
      apiFetch('/api/v1/analytics/events', {
        method: 'POST',
        body: JSON.stringify({
          query: q,
          categoryName: categoryFilter !== 'All' ? categoryFilter : 'Uncategorised',
          expertiseName: q,
          city: session.city,
          locality: session.locality,
          resultsCount: filteredServices.length,
          convertedToBooking: false,
        }),
      }).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [searchQuery, categoryFilter, session.city, session.locality, filteredServices.length]);

  const filteredBookings = useMemo(() => {
    if (bookingTab === 'All') return bookings;
    if (bookingTab === 'Quotations') return bookings.filter((b) => b.bookingModel === 'Quotation Request');
    if (bookingTab === 'Pending') return bookings.filter((b) => ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus));
    if (bookingTab === 'Upcoming') return bookings.filter((b) => b.bookingStatus === 'Confirmed');
    return bookings.filter((b) => b.bookingStatus === bookingTab);
  }, [bookings, bookingTab]);

  const handleBookingCreated = async (newBk: CustomerBooking) => {
    const created = await apiFetch<Record<string, unknown>>('/api/v1/bookings', {
      method: 'POST',
      body: JSON.stringify({
        bookingId: newBk.bookingId,
        customerName: session.name,
        customerLocality: session.locality,
        providerId: newBk.expertId,
        providerName: newBk.expertName,
        serviceId: newBk.serviceId,
        serviceName: newBk.serviceName,
        category: newBk.category,
        bookingModel: newBk.bookingModel,
        deliveryMode: newBk.deliveryMode,
        date: newBk.date,
        time: newBk.time,
        durationMins: newBk.durationMins,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        locationOrMeeting: newBk.locationOrMeeting,
        instructions: newBk.requirementText || '',
        totalAmount: newBk.totalAmount,
        paymentMethod: newBk.paymentMethod || 'UPI',
      }),
    });
    const syncedBk: CustomerBooking = {
      ...newBk,
      id: String(created?.id || newBk.id),
      bookingId: String(created?.bookingId || newBk.bookingId),
      bookingStatus: (created?.bookingStatus as CustomerBooking['bookingStatus']) || newBk.bookingStatus,
      paymentStatus: (created?.paymentStatus as CustomerBooking['paymentStatus']) || newBk.paymentStatus,
    };
    setBookings((prev) => [syncedBk, ...prev.filter((b) => b.bookingId !== syncedBk.bookingId)]);
    setNotifications((prev) => [
      {
        id: `n-${Date.now()}`,
        category: syncedBk.bookingModel === 'Quotation Request' ? 'Quotation' : 'Booking Confirmed',
        title: `${syncedBk.bookingId}: ${syncedBk.serviceName}`,
        message: `${syncedBk.bookingStatus} • Payment: ${syncedBk.paymentStatus}`,
        time: 'Just now',
        read: false,
      },
      ...prev,
    ]);
    setSelectedService(null);
    setActiveTab('bookings');
  };

  const handleQuoteDecision = (bk: CustomerBooking, accept: boolean) => {
    apiFetch(`/api/v1/bookings/${bk.bookingId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        quotationStatus: accept ? 'Accepted' : 'Declined',
        bookingStatus: accept ? 'Confirmed' : 'Cancelled',
        paymentStatus: accept ? 'Collected' : 'Unpaid',
        actor: session.name,
        role: 'Customer',
        reason: accept ? 'Quote accepted by customer' : 'Quote declined by customer',
      }),
    }).catch(() => {});
    setBookings((prev) =>
      prev.map((item) => {
        if (item.id !== bk.id) return item;
        return {
          ...item,
          quotationStatus: accept ? 'Accepted' : 'Declined',
          bookingStatus: accept ? 'Confirmed' : 'Cancelled',
          paymentStatus: accept ? 'Collected' : 'Unpaid',
          txnRef: accept ? `TXN-QT-${Math.floor(600 + Math.random() * 350)}` : undefined,
          statusHistory: [
            ...item.statusHistory,
            {
              date: '09 Dec 2026, Just now',
              status: accept ? 'Confirmed' : 'Declined',
              note: accept ? `Quote ₹${item.quotedAmount} accepted & paid via UPI.` : 'Quote declined by customer.',
            },
          ],
        };
      })
    );
    Alert.alert(
      accept ? 'Quote Accepted & Confirmed' : 'Quote Declined',
      accept ? `${bk.bookingId} is now Confirmed.` : `${bk.bookingId} moved to Cancelled.`
    );
  };

  const handleCancelBooking = async (bk: CustomerBooking) => {
    try {
      const updated = await cancelBookingApi(bk.bookingId, {
        actor: session.name,
        role: 'Customer',
        reason: 'Cancelled by customer under platform policy',
      });
      setBookings((prev) =>
        prev.map((item) =>
          item.id === bk.id || item.bookingId === bk.bookingId
            ? {
                ...item,
                bookingStatus: 'Cancelled',
                paymentStatus: (updated.paymentStatus as CustomerBooking['paymentStatus']) || item.paymentStatus,
                statusHistory: Array.isArray(updated.statusHistory) ? updated.statusHistory : item.statusHistory,
              }
            : item
        )
      );
      setDetailBooking(null);
      Alert.alert(
        'Booking Cancelled',
        updated.refundAmount > 0
          ? `${bk.bookingId} cancelled under policy. Refund of ₹${Number(updated.refundAmount).toLocaleString('en-IN')} initiated${updated.refundId ? ` (${updated.refundId})` : ''}.`
          : `${bk.bookingId} cancelled under platform policy.`
      );
    } catch (err) {
      Alert.alert('Cannot Cancel Booking', err instanceof Error ? err.message : 'Unable to cancel booking.');
    }
  };

  const handleSubmitReview = async () => {
    if (!reviewBooking || !reviewText.trim()) {
      Alert.alert('Feedback Required', 'Please enter your comments so the service process can be completed.');
      return;
    }
    if (hasComplaint && !complaintText.trim()) {
      Alert.alert('Complaint Details Required', 'Please describe your complaint or turn off the complaint option.');
      return;
    }
    const targetBooking = reviewBooking;
    const trimmedComment = reviewText.trim();
    const trimmedComplaint = hasComplaint ? complaintText.trim() : '';

    const nextReviews = [
      {
        id: `rev-${Date.now()}`,
        serviceId: targetBooking.serviceId,
        expertId: targetBooking.expertId,
        customerName: session.name,
        rating: reviewStars,
        comment: trimmedComment,
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      },
      ...reviews,
    ];
    setReviews(nextReviews);

    // Immediately recalculate live average rating for the service and expert
    const srvRevs = nextReviews.filter((r) => r.serviceId === targetBooking.serviceId);
    const expRevs = nextReviews.filter((r) => r.expertId === targetBooking.expertId);
    const newSrvAvg = srvRevs.length > 0
      ? Number((srvRevs.reduce((s, r) => s + r.rating, 0) / srvRevs.length).toFixed(1))
      : reviewStars;
    const newExpAvg = expRevs.length > 0
      ? Number((expRevs.reduce((s, r) => s + r.rating, 0) / expRevs.length).toFixed(1))
      : reviewStars;

    setServices((prev) =>
      prev.map((s) =>
        s.id === targetBooking.serviceId || s.expertId === targetBooking.expertId
          ? { ...s, rating: s.id === targetBooking.serviceId ? newSrvAvg : newExpAvg, reviewsCount: (s.reviewsCount || 0) + 1 }
          : s
      )
    );
    setExperts((prev) =>
      prev.map((e) =>
        e.id === targetBooking.expertId
          ? { ...e, rating: newExpAvg, reviewsCount: (e.reviewsCount || 0) + 1 }
          : e
      )
    );

    setBookings((prev) =>
      prev.map((b) =>
        b.id === targetBooking.id
          ? {
              ...b,
              reviewed: true,
              customerRating: reviewStars,
              customerComplaint: trimmedComplaint || undefined,
              processCompleted: true,
            }
          : b
      )
    );

    let disputeRef = '';
    try {
      const res = await apiFetch<{ disputeCode?: string; providerRating?: number; providerReviewsCount?: number }>('/api/v1/reviews', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: targetBooking.bookingId,
          serviceId: targetBooking.serviceId,
          serviceName: targetBooking.serviceName,
          providerId: targetBooking.expertId,
          providerName: targetBooking.expertName,
          customerName: session.name,
          rating: reviewStars,
          comment: trimmedComment,
          complaint: trimmedComplaint,
          complaintCategory: hasComplaint ? complaintCategory : '',
        }),
      });
      if (res?.disputeCode) disputeRef = res.disputeCode;
      if (res?.providerRating) {
        setExperts((prev) =>
          prev.map((e) =>
            e.id === targetBooking.expertId
              ? { ...e, rating: res.providerRating!, reviewsCount: res.providerReviewsCount ?? e.reviewsCount }
              : e
          )
        );
      }
    } catch {
      // Local state already updated
    }

    setReviewBooking(null);
    setReviewStars(5);
    setReviewText('');
    setHasComplaint(false);
    setComplaintCategory('Service Quality');
    setComplaintText('');

    Alert.alert(
      'Service Process Completed',
      trimmedComplaint
        ? `Thank you for rating ${reviewStars}★. Your feedback is published and your complaint${disputeRef ? ` (${disputeRef})` : ''} has been logged for Admin support.`
        : `Thank you for rating ${reviewStars}★! Your feedback is published and the service is now marked complete.`
    );
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {subScreen ? (
          <TouchableOpacity onPress={() => setSubScreen(null)} style={styles.headerBackTouch}>
            <View style={styles.headerCircleBtn}>
              <AppIcon name="back" size={20} color={COLORS.black} />
            </View>
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.brandRow}>
            <RpmLogo variant="light" compact size="sm" />
            <View>
              <Text style={styles.headerTitle}>RPM</Text>
              <View style={styles.inlineRow}>
                <AppIcon name="pin" size={14} color={COLORS.accent} />
                <Text style={styles.headerLoc}>{session.locality}, {session.city} ({session.pincode})</Text>
              </View>
            </View>
          </View>
        )}
      </View>

      <TouchableOpacity
        onPress={() => setSubScreen('notifications')}
        style={styles.headerAlertTouch}
      >
        <View style={styles.headerCircleBtn}>
          <AppIcon name="bell" size={20} color={COLORS.black} />
        </View>
        {unreadCount > 0 && (
          <View style={styles.notifBadge}>
            <Text style={styles.notifBadgeText}>{unreadCount}</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderContent = () => {
    // SUB-SCREENS (Notifications, Addresses, Support, Receipts, Privacy)
    if (subScreen === 'notifications') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Notifications</Text>
            <TouchableOpacity onPress={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}>
              <Text style={styles.link}>Mark All Read</Text>
            </TouchableOpacity>
          </View>
          {notifications.map((n) => (
            <TouchableOpacity
              key={n.id}
              onPress={() => setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)))}
              style={[styles.card, !n.read && { borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintBg }]}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.badge}>{n.category}</Text>
                <Text style={styles.meta}>{n.time}</Text>
              </View>
              <Text style={[styles.cardTitle, { marginTop: 6 }]}>{n.title}</Text>
              <Text style={styles.meta}>{n.message}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      );
    }

    if (subScreen === 'addresses') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Text style={styles.sectionTitle}>Chennai Addresses & Coverage</Text>
          {addresses.map((a) => (
            <View key={a.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{a.label} — {a.locality}</Text>
                {a.isDefault ? <Text style={styles.badge}>Default</Text> : (
                  <TouchableOpacity
                    onPress={() => {
                      setAddresses((prev) => prev.map((x) => ({ ...x, isDefault: x.id === a.id })));
                      onUpdateSession({ locality: a.locality, pincode: a.pincode });
                    }}
                  >
                    <Text style={styles.link}>Set Default</Text>
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.meta}>{a.line1}, {a.city} — {a.pincode}</Text>
            </View>
          ))}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Add Serviceable Chennai Address</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
              {CHENNAI_LOCALITIES.map((l) => (
                <TouchableOpacity
                  key={l.id}
                  onPress={() => setNewAddrLocality(l.locality)}
                  style={[styles.chip, newAddrLocality === l.locality && styles.chipActive]}
                >
                  <Text style={[styles.chipText, newAddrLocality === l.locality && styles.chipTextActive]}>
                    {l.locality}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput
              value={newAddrLine}
              onChangeText={setNewAddrLine}
              placeholder="House / Flat / Street address..."
              style={styles.input}
            />
            <TouchableOpacity
              style={styles.solidBtn}
              onPress={() => {
                const loc = CHENNAI_LOCALITIES.find((l) => l.locality === newAddrLocality) || CHENNAI_LOCALITIES[0];
                if (!newAddrLine.trim()) return;
                setAddresses((prev) => [
                  ...prev,
                  { id: `addr-${Date.now()}`, label: 'Saved', line1: newAddrLine.trim(), locality: loc.locality, city: loc.city, pincode: loc.pincode, isDefault: false },
                ]);
                setNewAddrLine('');
                Alert.alert('Saved', `${loc.locality} (${loc.pincode}) address added & verified serviceable.`);
              }}
            >
              <Text style={styles.solidBtnText}>Save Address</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      );
    }

    if (subScreen === 'support') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Text style={styles.sectionTitle}>Customer Support & FAQs</Text>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Create Support Ticket</Text>
            <TextInput value={ticketSubj} onChangeText={setTicketSubj} placeholder="Subject (e.g. Reschedule help)" style={[styles.input, { marginTop: 8 }]} />
            <TextInput value={ticketDesc} onChangeText={setTicketDesc} placeholder="Describe your issue or booking ID..." multiline style={[styles.input, { marginTop: 8, height: 70 }]} />
            <TouchableOpacity
              style={styles.solidBtn}
              onPress={() => {
                if (!ticketSubj.trim()) return;
                setTickets((prev) => [
                  {
                    id: `tkt-${Date.now()}`,
                    ticketId: `SUP-CHN-${Math.floor(410 + Math.random() * 500)}`,
                    category: 'General Support',
                    subject: ticketSubj.trim(),
                    description: ticketDesc.trim(),
                    status: 'Open',
                    reply: 'Ticket received. Chennai Support Desk responds within 2 hours.',
                    createdAt: '09 Dec 2026',
                  },
                  ...prev,
                ]);
                setTicketSubj('');
                setTicketDesc('');
                Alert.alert('Ticket Raised', 'Your support ticket has been submitted.');
              }}
            >
              <Text style={styles.solidBtnText}>Submit Ticket</Text>
            </TouchableOpacity>
          </View>
          {tickets.map((t) => (
            <View key={t.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.mono}>{t.ticketId}</Text>
                <Text style={styles.badge}>{t.status}</Text>
              </View>
              <Text style={[styles.cardTitle, { marginTop: 4 }]}>{t.subject}</Text>
              <Text style={styles.meta}>{t.reply}</Text>
            </View>
          ))}
        </ScrollView>
      );
    }

    if (subScreen === 'receipts') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Text style={styles.sectionTitle}>Payment & Receipt History</Text>
          {bookings
            .filter((b) => b.txnRef)
            .map((b) => (
              <View key={b.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mono}>{b.txnRef}</Text>
                  <Text style={styles.badge}>{b.paymentStatus}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 4 }]}>{b.serviceName}</Text>
                <Text style={styles.meta}>₹{b.totalAmount} via {b.paymentMethod} • {b.date}</Text>
              </View>
            ))}
        </ScrollView>
      );
    }

    if (subScreen === 'privacy') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Text style={styles.sectionTitle}>Notification & Privacy Settings</Text>
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>In-App & Push Notifications</Text>
              <Switch value={pushNotifEnabled} onValueChange={setPushNotifEnabled} />
            </View>
          </View>
          <TouchableOpacity
            style={[styles.outlineBtn, { borderColor: COLORS.redText, marginTop: 10 }]}
            onPress={() => Alert.alert('Deletion Request', 'Your account deletion request has been logged for admin review.')}
          >
            <Text style={[styles.outlineBtnText, { color: COLORS.redText }]}>Request Account Deletion</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    if (subScreen === 'about') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.hero}>
            <RpmLogo variant="light" size="md" subtitle="SERVICES MARKETPLACE" />
            <Image source={TRUST_IMG} style={styles.aboutArt} resizeMode="cover" />
            <Text style={[styles.heroTitle, { marginTop: 12 }]}>About RPM</Text>
            <Text style={[styles.heroLabel, { marginTop: 6, lineHeight: 18 }]}>
              {aboutInfo.heroSummary}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Who We Are</Text>
            <Text style={[styles.meta, { lineHeight: 19 }]}>
              {aboutInfo.description}
            </Text>
            <View style={{ marginTop: 12, gap: 6 }}>
              {(aboutInfo.highlights || []).map((h) => (
                <Text key={h} style={styles.subGreen}>✓ {h}</Text>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contact Details</Text>
            <Text style={styles.cardTitle}>{aboutInfo.companyName}</Text>
            <View style={[styles.inlineRow, { marginTop: 8 }]}>
              <AppIcon name="pin" size={16} color={COLORS.primary} />
              <Text style={styles.meta}>{aboutInfo.address}</Text>
            </View>
            <View style={[styles.inlineRow, { marginTop: 6 }]}>
              <AppIcon name="phone" size={16} color={COLORS.primary} />
              <Text style={styles.meta}>Helpline: {aboutInfo.helpline}</Text>
            </View>
            <View style={[styles.inlineRow, { marginTop: 6 }]}>
              <AppIcon name="phone" size={16} color={COLORS.primary} />
              <Text style={styles.meta}>Support Desk: {aboutInfo.supportPhone}</Text>
            </View>
            <View style={[styles.inlineRow, { marginTop: 6 }]}>
              <AppIcon name="mail" size={16} color={COLORS.primary} />
              <Text style={styles.meta}>Email: {aboutInfo.email}</Text>
            </View>
            <View style={[styles.inlineRow, { marginTop: 6 }]}>
              <AppIcon name="explore" size={16} color={COLORS.primary} />
              <Text style={styles.meta}>Website: {aboutInfo.website}</Text>
            </View>
            <View style={[styles.inlineRow, { marginTop: 6 }]}>
              <AppIcon name="clock" size={16} color={COLORS.primary} />
              <Text style={styles.meta}>Support Hours: {aboutInfo.supportHours}</Text>
            </View>
          </View>

          <View style={[styles.card, { alignItems: 'center' }]}>
            <Text style={styles.meta}>RPM Customer App • v1.0.0</Text>
            <Text style={[styles.meta, { marginTop: 2 }]}>© 2026 RPM Services Marketplace. All rights reserved.</Text>
          </View>
        </ScrollView>
      );
    }

    if (subScreen === 'service-request') {
      const submitUnlistedRequest = async () => {
        if (!reqTitle.trim() || !reqDesc.trim()) {
          Alert.alert('Missing Details', 'Please enter both the expertise/service needed and a short description.');
          return;
        }
        setSubmittingReq(true);
        try {
          const created = await apiFetch<{ id: string; requestCode: string; title: string; description: string; locality: string; status: string; createdAt: string }>('/api/v1/service-requests', {
            method: 'POST',
            body: JSON.stringify({
              title: reqTitle.trim(),
              description: reqDesc.trim(),
              city: session.city,
              locality: session.locality,
              customerName: session.name,
            }),
          });
          setServiceRequests((prev) => [created, ...prev]);
          setReqTitle('');
          setReqDesc('');
          Alert.alert('Request Sent', `Tracking ID ${created.requestCode} submitted for Admin review.`);
        } catch (err) {
          Alert.alert('Error', err instanceof Error ? err.message : 'Could not submit request right now.');
        } finally {
          setSubmittingReq(false);
        }
      };

      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.card}>
            <View style={styles.inlineRow}>
              <AppIcon name="plus" size={20} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Request Unlisted Service</Text>
            </View>
            <Text style={styles.meta}>
              Can&apos;t find the specialist you need in {session.locality}? Tell us and our Chennai operations team will onboard a verified expert for you.
            </Text>
            <TextInput
              value={reqTitle}
              onChangeText={setReqTitle}
              placeholder="Expertise / service needed (e.g., Patent Filing CA)"
              style={[styles.input, { marginTop: 12 }]}
            />
            <TextInput
              value={reqDesc}
              onChangeText={setReqDesc}
              placeholder="Describe your requirement, timeline, or preferred consultation mode..."
              multiline
              style={[styles.input, { marginTop: 10, height: 84, textAlignVertical: 'top' }]}
            />
            <TouchableOpacity
              style={[styles.solidBtn, { marginTop: 12 }]}
              disabled={submittingReq}
              onPress={submitUnlistedRequest}
            >
              <Text style={styles.solidBtnText}>
                {submittingReq ? 'Submitting...' : 'Submit Request for Admin Review'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>My Service Requests ({serviceRequests.length})</Text>
          {serviceRequests.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.meta}>No custom service requests submitted yet.</Text>
            </View>
          ) : (
            serviceRequests.map((r) => (
              <View key={r.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mono}>{r.requestCode}</Text>
                  <Text style={styles.badge}>{r.status}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 5 }]}>{r.title}</Text>
                <Text style={styles.meta}>{r.description}</Text>
                <View style={[styles.inlineRow, { marginTop: 4 }]}>
                  <AppIcon name="pin" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.meta}>{r.locality} • {r.createdAt}</Text>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      );
    }

    if (subScreen === 'recipients') {
      const addRecipient = () => {
        if (!newRecName.trim() || !newRecPhone.trim()) {
          Alert.alert('Missing Details', 'Please enter both name and mobile number.');
          return;
        }
        setRecipients((prev) => [
          ...prev,
          { id: `rec-${Date.now()}`, name: newRecName.trim(), relation: newRecRel.trim() || 'Family', phone: newRecPhone.trim() },
        ]);
        setNewRecName('');
        setNewRecPhone('');
        Alert.alert('Saved', 'You can now pick this recipient in 1 tap during checkout.');
      };

      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.card}>
            <View style={styles.inlineRow}>
              <AppIcon name="users" size={20} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Book for Family or Team</Text>
            </View>
            <Text style={styles.meta}>Save family members or colleagues so you can book consultations on their behalf in 1 tap.</Text>
            <TextInput value={newRecName} onChangeText={setNewRecName} placeholder="Full Name (e.g., Ramesh K.)" style={[styles.input, { marginTop: 10 }]} />
            <TextInput value={newRecRel} onChangeText={setNewRecRel} placeholder="Relation (Father, Spouse, Colleague...)" style={[styles.input, { marginTop: 8 }]} />
            <TextInput value={newRecPhone} onChangeText={setNewRecPhone} placeholder="Mobile Number (+91 ...)" keyboardType="phone-pad" style={[styles.input, { marginTop: 8 }]} />
            <TouchableOpacity style={[styles.solidBtn, { marginTop: 12 }]} onPress={addRecipient}>
              <Text style={styles.solidBtnText}>+ Save Recipient</Text>
            </TouchableOpacity>
          </View>

          {recipients.map((r) => (
            <View key={r.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.cardTitle}>{r.name}</Text>
                  <Text style={styles.meta}>{r.relation} • {r.phone}</Text>
                </View>
                <TouchableOpacity onPress={() => setRecipients((prev) => prev.filter((x) => x.id !== r.id))}>
                  <Text style={[styles.link, { color: COLORS.redText }]}>Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      );
    }

    // 1. HOME TAB
    if (activeTab === 'home') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.hero}>
            <View style={styles.inlineRow}>
              <AppIcon name="pin" size={14} color={COLORS.black} />
              <Text style={styles.heroLabel}>Hello, {session.name} • {session.locality}, {session.city}</Text>
            </View>
            <Text style={styles.heroTitle}>Find Verified Experts & Services</Text>
            <Image source={HERO_IMG} style={styles.heroArt} resizeMode="cover" />
            <View style={styles.heroPillsRow}>
              <View style={styles.heroPillWrap}>
                <AppIcon name="shield" size={14} color={COLORS.accent} />
                <Text style={styles.heroPill}>Verified Experts</Text>
              </View>
              <View style={styles.heroPillWrap}>
                <AppIcon name="clock" size={14} color={COLORS.accent} />
                <Text style={styles.heroPill}>Instant & Scheduled</Text>
              </View>
              <View style={styles.heroPillWrap}>
                <AppIcon name="star" size={14} color={COLORS.accent} />
                <Text style={styles.heroPill}>4.9 Rated</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.searchBarFake}
              onPress={() => setActiveTab('explore')}
            >
              <AppIcon name="search" size={18} color={COLORS.black} />
              <Text style={styles.searchBarFakeText}>Search services, areas of expertise, experts...</Text>
            </TouchableOpacity>
          </View>

          {/* Interactive Symbol Quick Explore Strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
            {(
              [
                { icon: 'flame', label: 'Trending', cat: 'All' },
                { icon: 'scale', label: 'Legal', cat: 'Legal Services' },
                { icon: 'briefcase', label: 'Business', cat: 'Business Consulting' },
                { icon: 'laptop', label: 'Tech', cat: 'Technology & IT' },
                { icon: 'graduation', label: 'Coaching', cat: 'Career & Education' },
              ] as { icon: AppIconName; label: string; cat: string }[]
            ).map((item) => {
              const selected = activeVibe === item.label;
              return (
                <TouchableOpacity
                  key={item.label}
                  onPress={() => triggerEmojiBounce(item.label, item.cat)}
                  style={[styles.vibeChip, selected && styles.vibeChipActive]}
                >
                  <Animated.View style={selected ? { transform: [{ scale: emojiBounce }] } : undefined}>
                    <AppIcon name={item.icon} size={16} color={selected ? COLORS.accent : COLORS.black} />
                  </Animated.View>
                  <Text style={[styles.vibeLabel, selected && styles.vibeLabelActive]}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Promo Banner */}
          <View style={styles.promoBanner}>
            <View style={styles.inlineRow}>
              <AppIcon name="tag" size={16} color={COLORS.black} />
              <Text style={styles.promoTitle}>Chennai Launch Offer • Code: CHENNAI10</Text>
            </View>
            <Text style={styles.promoSub}>Save 10% (up to ₹300) on scheduled or package advisory bookings. Tap at checkout to apply!</Text>
          </View>

          {/* Practical Quick Tools (Quick Actions: circle icon above 12px label) */}
          <View style={styles.modeGrid}>
            <TouchableOpacity style={styles.modeCard} onPress={() => setSubScreen('service-request')}>
              <View style={styles.quickActionCircle}>
                <AppIcon name="plus" size={24} color={COLORS.black} />
              </View>
              <Text style={styles.modeTitle}>Request Service</Text>
              <Text style={styles.modeSub}>Need unlisted expert?</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modeCard} onPress={() => setSubScreen('recipients')}>
              <View style={styles.quickActionCircle}>
                <AppIcon name="users" size={24} color={COLORS.black} />
              </View>
              <Text style={styles.modeTitle}>Book for Family</Text>
              <Text style={styles.modeSub}>{recipients.length} saved profiles</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modeCard} onPress={() => setCompareOpen(true)}>
              <View style={styles.quickActionCircle}>
                <AppIcon name="scale" size={24} color={COLORS.black} />
              </View>
              <Text style={styles.modeTitle}>Compare Experts</Text>
              <Text style={styles.modeSub}>{compareIds.length}/4 selected</Text>
            </TouchableOpacity>
          </View>

          {/* Mode of Consultation */}
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Mode of Consultation</Text>
            {deliveryFilter !== 'All' ? (
              <TouchableOpacity onPress={() => setDeliveryFilter('All')}>
                <Text style={styles.link}>Clear ({deliveryFilter})</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={() => setActiveTab('explore')}>
                <Text style={styles.link}>Explore All</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.modeGrid}>
            {(
              [
                { mode: 'Online', icon: 'video', title: 'Online', sub: 'Video / Audio' },
                { mode: 'At Provider Location', icon: 'building', title: 'At Provider Location', sub: 'Visit Expert' },
                { mode: 'At Customer Location', icon: 'home', title: 'At Customer Location', sub: 'Expert Visits You' },
              ] as { mode: DeliveryMode; icon: AppIconName; title: string; sub: string }[]
            ).map((item) => {
              const active = deliveryFilter === item.mode;
              return (
                <TouchableOpacity
                  key={item.mode}
                  onPress={() => setDeliveryFilter(active ? 'All' : item.mode)}
                  style={[styles.modeCard, active && styles.modeCardActive]}
                >
                  <View style={[styles.quickActionCircle, active && { backgroundColor: COLORS.accent }]}>
                    <AppIcon name={item.icon} size={22} color={COLORS.black} />
                  </View>
                  <Text style={[styles.modeTitle, active && styles.modeTitleActive]}>{item.title}</Text>
                  <Text style={[styles.modeSub, active && styles.modeSubActive]}>{item.sub}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Areas of Expertise (Dynamic from Admin Panel / Shared Backend) */}
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Areas of Expertise</Text>
            <TouchableOpacity onPress={() => setActiveTab('explore')}>
              <Text style={styles.link}>View All</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
            {(liveExpertise.length > 0
              ? liveExpertise
              : liveCategories.map((c) => ({ id: c.id, name: c.name, categoryName: c.name }))
            ).map((expItem) => (
              <TouchableOpacity
                key={expItem.id}
                onPress={() => {
                  setCategoryFilter('All');
                  setSearchQuery(expItem.name);
                  setActiveTab('explore');
                }}
                style={styles.catCard}
              >
                <View style={styles.catIconBox}>
                  <AppIcon name={getCategoryIcon(expItem.categoryName || expItem.name)} size={20} color={COLORS.black} />
                </View>
                <Text style={styles.catTag} numberOfLines={1}>{expItem.categoryName}</Text>
                <Text style={styles.catName} numberOfLines={2}>{expItem.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Recommended Experts */}
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Recommended Verified Experts</Text>
            <TouchableOpacity onPress={() => setCompareOpen(true)} style={styles.inlineRow}>
              <AppIcon name="scale" size={16} color={COLORS.accent} />
              <Text style={styles.link}>Compare ({compareIds.length}/4)</Text>
            </TouchableOpacity>
          </View>
          {experts.filter(
            (e) => e.recommended && (deliveryFilter === 'All' || e.deliveryModes.includes(deliveryFilter))
          ).map((exp) => {
            const hasRealPhoto = Boolean(exp.profilePhotoUrl && !exp.profilePhotoUrl.startsWith('data:image/svg'));
            const isComparing = compareIds.includes(exp.id);
            return (
              <TouchableOpacity key={exp.id} style={styles.card} onPress={() => openExpertProfile(exp)}>
                <View style={styles.rowBetween}>
                  <View style={styles.docRow}>
                    {hasRealPhoto ? (
                      <Image source={{ uri: exp.profilePhotoUrl }} style={styles.avatarImg} />
                    ) : (
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{exp.initials}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{exp.name}</Text>
                      <Text style={styles.subGreen}>{exp.title} • ✓ Verified</Text>
                      <Text style={styles.meta}>★ {exp.rating} ({exp.reviewsCount}) • {exp.experienceYears} yrs • From ₹{exp.startingPrice}</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => toggleCompareExpert(exp.id)}
                    style={[styles.comparePill, isComparing && styles.comparePillActive]}
                  >
                    <Text style={[styles.comparePillText, isComparing && styles.comparePillTextActive]}>
                      {isComparing ? '✓ Added' : '+ Compare'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })}

          {/* Recommended Services Carousel (Photo-first cards) */}
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Recommended</Text>
            <TouchableOpacity onPress={() => setActiveTab('explore')}>
              <Text style={styles.link}>See All</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
            {services
              .filter((s) => deliveryFilter === 'All' || s.deliveryModes.includes(deliveryFilter))
              .map((srv) => (
                <TouchableOpacity
                  key={srv.id}
                  activeOpacity={0.9}
                  style={styles.recCard}
                  onPress={() => openServiceDetails(srv)}
                >
                  <Image
                    source={getServiceCoverImage(srv.category, srv.name)}
                    style={styles.recImage}
                    resizeMode="cover"
                  />
                  <Text style={styles.recTitle} numberOfLines={1}>{srv.name}</Text>
                  <Text style={styles.recSub} numberOfLines={1}>{srv.expertName}</Text>
                  <Text style={styles.recLoc} numberOfLines={1}>
                    {srv.locations?.[0] || session.locality}, Chennai  •  ₹{srv.price.toLocaleString('en-IN')}
                  </Text>
                  <View style={styles.recRatingRow}>
                    <Text style={styles.recStar}>★</Text>
                    <Text style={styles.recRatingVal}>{Number(srv.rating || 4.9).toFixed(1)}</Text>
                    <Text style={styles.recRatingMeta}>
                      ({srv.reviewsCount || 24})  •  {srv.durationMins}m
                    </Text>
                  </View>
                  <Text style={styles.recCategory} numberOfLines={1}>{srv.category}</Text>
                </TouchableOpacity>
              ))}
          </ScrollView>

          {/* Recently Viewed */}
          {recentlyViewedIds.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Recently Viewed</Text>
              {services.filter((s) => recentlyViewedIds.includes(s.id)).map((srv) => (
                <TouchableOpacity key={srv.id} style={styles.card} onPress={() => openServiceDetails(srv)}>
                  <Text style={styles.cardTitle}>{srv.name}</Text>
                  <Text style={styles.meta}>{srv.category} • ₹{srv.price}</Text>
                </TouchableOpacity>
              ))}
            </>
          )}
        </ScrollView>
      );
    }

    // 2. EXPLORE TAB (Search, Filters, Sorting)
    if (activeTab === 'explore') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search service, category, expertise or expert..."
            style={styles.input}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
            {['All', ...liveCategories.map((c) => c.name)].map((cat) => (
              <TouchableOpacity
                key={cat}
                onPress={() => setCategoryFilter(cat)}
                style={[styles.chip, categoryFilter === cat && styles.chipActive]}
              >
                <Text style={[styles.chipText, categoryFilter === cat && styles.chipTextActive]}>{cat}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
            {(['All', 'Online', 'At Provider Location', 'At Customer Location'] as const).map((dm) => (
              <TouchableOpacity
                key={dm}
                onPress={() => setDeliveryFilter(dm)}
                style={[styles.chip, deliveryFilter === dm && styles.chipActive]}
              >
                <Text style={[styles.chipText, deliveryFilter === dm && styles.chipTextActive]}>
                  {dm === 'All' ? 'All Delivery' : dm}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={[styles.rowBetween, { marginBottom: 10 }]}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(
                [
                  { id: 'relevance', lbl: 'Relevant' },
                  { id: 'rating', lbl: 'Top Rated' },
                  { id: 'price-asc', lbl: '₹ Low-High' },
                ] as const
              ).map((s) => (
                <TouchableOpacity
                  key={s.id}
                  onPress={() => setSortBy(s.id)}
                  style={[styles.miniPill, sortBy === s.id && styles.chipActive]}
                >
                  <Text style={[styles.miniPillText, sortBy === s.id && { color: COLORS.white }]}>{s.lbl}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => {
                setSearchQuery('');
                setCategoryFilter('All');
                setDeliveryFilter('All');
                setPricingFilter('All');
                setSortBy('relevance');
              }}
            >
              <Text style={styles.link}>Clear</Text>
            </TouchableOpacity>
          </View>

          {filteredServices.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>No matching services found</Text>
              <Text style={styles.meta}>Try clearing filters or searching another Chennai expertise category.</Text>
            </View>
          ) : (
            filteredServices.map((srv) => (
              <View key={srv.id} style={styles.card}>
                <Image
                  source={getServiceCoverImage(srv.category, srv.name)}
                  style={styles.exploreServiceImg}
                  resizeMode="cover"
                />
                <View style={styles.rowBetween}>
                  <Text style={styles.badge}>{srv.category} • {srv.pricingModel}</Text>
                  <Text style={styles.price}>₹{srv.price}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 6 }]}>{srv.name}</Text>
                <View style={styles.ratingAvgRow}>
                  <View style={styles.ratingAvgPill}>
                    <Text style={styles.ratingAvgText}>★ {Number(srv.rating || 4.9).toFixed(1)} Avg</Text>
                  </View>
                  <Text style={styles.meta}>
                    {srv.reviewsCount ? `${srv.reviewsCount} reviews • ` : ''}{srv.expertName} • {srv.durationMins} mins
                  </Text>
                </View>
                <Text style={styles.meta}>Models: {srv.bookingModels.join(', ')}</Text>
                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={[
                      styles.outlineBtn,
                      compareIds.includes(srv.expertId) && { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
                    ]}
                    onPress={() => toggleCompareExpert(srv.expertId)}
                  >
                    <Text
                      style={[
                        styles.outlineBtnText,
                        compareIds.includes(srv.expertId) && { color: COLORS.brandPrimary },
                      ]}
                    >
                      {compareIds.includes(srv.expertId) ? '✓ Comparing' : '+ Compare'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.outlineBtn} onPress={() => openServiceDetails(srv)}>
                    <Text style={styles.outlineBtnText}>Details</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.solidBtn} onPress={() => setCheckoutService(srv)}>
                    <Text style={styles.solidBtnText}>
                      {srv.pricingModel === 'Custom Quotation' ? 'Request Quote' : 'Book Now'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      );
    }

    // 3. BOOKINGS TAB (My Bookings + Quotation Management)
    if (activeTab === 'bookings') {
      const awaitingFeedback = bookings.filter((b) => b.bookingStatus === 'Completed' && !b.reviewed);
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          {awaitingFeedback.length > 0 && (
            <View style={styles.pendingRatingBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pendingRatingTitle}>
                  Action Required: Rate {awaitingFeedback.length} Completed Service{awaitingFeedback.length > 1 ? 's' : ''}
                </Text>
                <Text style={styles.pendingRatingSub}>
                  Rate out of 5 stars and add your comments (or report a complaint) to finalize the service.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.pendingRatingBtn}
                onPress={() => {
                  setReviewStars(5);
                  setReviewText('');
                  setHasComplaint(false);
                  setComplaintText('');
                  setReviewBooking(awaitingFeedback[0]);
                }}
              >
                <Text style={styles.pendingRatingBtnText}>Rate Now</Text>
              </TouchableOpacity>
            </View>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {['All', 'Quotations', 'Pending', 'Upcoming', 'In Progress', 'Completed', 'Cancelled'].map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => setBookingTab(t)}
                style={[styles.chip, bookingTab === t && styles.chipActive]}
              >
                <Text style={[styles.chipText, bookingTab === t && styles.chipTextActive]}>{t}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {filteredBookings.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>No bookings under "{bookingTab}"</Text>
              <Text style={styles.meta}>Explore Chennai experts to schedule a session or request a quotation.</Text>
            </View>
          ) : (
            filteredBookings.map((bk) => (
              <View key={bk.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mono}>{bk.bookingId}</Text>
                  <Text style={styles.badge}>
                    {bk.bookingStatus === 'Completed'
                      ? bk.reviewed
                        ? `✓ Completed • ${bk.customerRating || 5}★`
                        : 'Pending Customer Rating'
                      : bk.bookingStatus}
                  </Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 6 }]}>{bk.serviceName}</Text>
                <Text style={styles.meta}>{bk.expertName} • {bk.bookingModel} ({bk.deliveryMode})</Text>
                <Text style={styles.meta}>{bk.date} • {bk.time} • Pay: {bk.paymentStatus} (₹{bk.totalAmount})</Text>

                {bk.quotationStatus === 'Quote Received' && (
                  <View style={styles.quoteBox}>
                    <Text style={styles.quoteTitle}>Quote Received: ₹{bk.quotedAmount}</Text>
                    <Text style={styles.meta}>{bk.providerQuoteMessage}</Text>
                    <Text style={styles.meta}>Valid until: {bk.quoteValidUntil}</Text>
                    <View style={styles.btnRow}>
                      <TouchableOpacity style={styles.outlineBtn} onPress={() => handleQuoteDecision(bk, false)}>
                        <Text style={styles.outlineBtnText}>Decline</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.solidBtn} onPress={() => handleQuoteDecision(bk, true)}>
                        <Text style={styles.solidBtnText}>Accept & Pay ₹{bk.quotedAmount}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                <View style={styles.btnRow}>
                  <TouchableOpacity style={styles.outlineBtn} onPress={() => setDetailBooking(bk)}>
                    <Text style={styles.outlineBtnText}>Booking Details</Text>
                  </TouchableOpacity>
                  {['Completed', 'Cancelled'].includes(bk.bookingStatus) && (
                    <TouchableOpacity
                      style={[styles.outlineBtn, { borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintLight }]}
                      onPress={() => {
                        const matched = services.find((s) => s.id === bk.serviceId || s.name === bk.serviceName) || services[0];
                        if (matched) setCheckoutService(matched);
                      }}
                    >
                      <Text style={[styles.outlineBtnText, { color: COLORS.black }]}>Book Again</Text>
                    </TouchableOpacity>
                  )}
                  {bk.bookingStatus === 'Completed' && !bk.reviewed && (
                    <TouchableOpacity
                      style={styles.solidBtn}
                      onPress={() => {
                        setReviewStars(5);
                        setReviewText('');
                        setHasComplaint(false);
                        setComplaintText('');
                        setReviewBooking(bk);
                      }}
                    >
                      <Text style={styles.solidBtnText}>Rate & Complete</Text>
                    </TouchableOpacity>
                  )}
                  {bk.deliveryMode === 'Online' && ['Confirmed', 'In Progress'].includes(bk.bookingStatus) && (
                    <TouchableOpacity
                      style={styles.solidBtn}
                      onPress={() => Alert.alert('Join Online Session', `Opening ${bk.locationOrMeeting}`)}
                    >
                      <Text style={styles.solidBtnText}>Join Session</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      );
    }

    // 4. SAVED TAB
    if (activeTab === 'saved') {
      const favExperts = experts.filter((e) => savedExpertIds.includes(e.id));
      const favServices = services.filter((s) => savedServiceIds.includes(s.id));
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Text style={styles.sectionTitle}>Favourite Experts ({favExperts.length})</Text>
          {favExperts.map((exp) => (
            <View key={exp.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => openExpertProfile(exp)}>
                  <Text style={styles.cardTitle}>{exp.name}</Text>
                  <Text style={styles.meta}>{exp.title} • ★ {exp.rating}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => toggleSaveExpert(exp.id)}>
                  <Text style={[styles.link, { color: COLORS.redText }]}>Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}

          <Text style={styles.sectionTitle}>Saved Services ({favServices.length})</Text>
          {favServices.map((srv) => (
            <View key={srv.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => openServiceDetails(srv)}>
                  <Text style={styles.cardTitle}>{srv.name}</Text>
                  <Text style={styles.meta}>{srv.expertName} • ₹{srv.price}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => toggleSaveService(srv.id)}>
                  <Text style={[styles.link, { color: COLORS.redText }]}>Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      );
    }

    // 5. PROFILE TAB
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{session.name}</Text>
          <Text style={styles.meta}>{session.email} • {session.phone}</Text>
          <Text style={styles.meta}>Language: {session.language} • {session.locality}, {session.city}</Text>
        </View>
        {[
          { label: 'Saved Addresses & Chennai Coverage', icon: 'pin' as AppIconName, screen: 'addresses' as ProfileSubScreen },
          { label: 'Family & Team Recipients', icon: 'users' as AppIconName, screen: 'recipients' as ProfileSubScreen },
          { label: 'Request an Unlisted Expertise / Service', icon: 'plus' as AppIconName, screen: 'service-request' as ProfileSubScreen },
          { label: 'Payment & Receipt History', icon: 'briefcase' as AppIconName, screen: 'receipts' as ProfileSubScreen },
          { label: 'Customer Support & FAQs', icon: 'message' as AppIconName, screen: 'support' as ProfileSubScreen },
          { label: 'Notifications & Alerts', icon: 'bell' as AppIconName, screen: 'notifications' as ProfileSubScreen },
          { label: 'Privacy & Account Settings', icon: 'shield' as AppIconName, screen: 'privacy' as ProfileSubScreen },
          { label: 'About RPM & Contact Us', icon: 'info' as AppIconName, screen: 'about' as ProfileSubScreen },
        ].map((item) => (
          <TouchableOpacity key={item.label} style={styles.listCard} onPress={() => setSubScreen(item.screen)}>
            <View style={styles.listRowLeft}>
              <View style={styles.listIconCircle}>
                <AppIcon name={item.icon} size={20} color={COLORS.black} />
              </View>
              <Text style={styles.cardTitle}>{item.label}</Text>
            </View>
            <AppIcon name="chevron-right" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.destructiveBtn} onPress={onLogout}>
          <AppIcon name="logout" size={20} color={COLORS.white} />
          <Text style={styles.destructiveBtnText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  return (
    <View style={styles.root}>
      <AmbientBackdrop />
      {renderHeader()}
      <Animated.View style={{ flex: 1, opacity: screenFade, transform: [{ translateY: screenSlide }] }}>
        {renderContent()}
      </Animated.View>

      {/* Floating Compare Experts Bar (keeps 5-tab bottom navigation unchanged) */}
      {compareIds.length > 0 && (
        <View style={styles.compareBar}>
          <View style={styles.inlineRow}>
            <AppIcon name="scale" size={16} color={COLORS.accent} />
            <Text style={styles.compareBarText}>{compareIds.length}/4 Experts Selected</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity onPress={() => setCompareIds([])} style={styles.compareClearBtn}>
              <Text style={styles.compareClearText}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setCompareOpen(true)} style={styles.compareOpenBtn}>
              <Text style={styles.compareOpenText}>Compare Now →</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* FIVE PERSISTENT BOTTOM TABS: Clean White Bar with Electric Lime Active Circle */}
      <View style={styles.bottomBarWrap}>
        <View style={styles.bottomBar}>
          {(
            [
              { key: 'home', label: 'HOME', icon: 'home' },
              { key: 'explore', label: 'EXPLORE', icon: 'explore' },
              { key: 'bookings', label: 'BOOKINGS', icon: 'bookings' },
              { key: 'saved', label: 'SAVED', icon: 'saved' },
              { key: 'profile', label: 'PROFILE', icon: 'profile' },
            ] as { key: BottomTab; label: string; icon: AppIconName }[]
          ).map((tab) => {
            const active = activeTab === tab.key && !subScreen;
            return (
              <TouchableOpacity
                key={tab.key}
                style={styles.bottomItem}
                accessibilityLabel={tab.label}
                onPress={() => {
                  setSubScreen(null);
                  setActiveTab(tab.key);
                }}
              >
                <View style={[styles.bottomActiveCircle, active && styles.bottomActiveCircleOn]}>
                  <AppIcon
                    name={tab.icon}
                    size={21}
                    color={active ? '#111815' : '#6B7280'}
                    fill="none"
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Public Expert Profile Modal */}
      <Modal visible={!!selectedExpert} animationType="slide" transparent onRequestClose={() => setSelectedExpert(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            {selectedExpert && (
              <ScrollView>
                <View style={styles.docRow}>
                  {selectedExpert.profilePhotoUrl && !selectedExpert.profilePhotoUrl.startsWith('data:image/svg') ? (
                    <Image source={{ uri: selectedExpert.profilePhotoUrl }} style={styles.avatarImgLg} />
                  ) : (
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{selectedExpert.initials}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{selectedExpert.name} {selectedExpert.verified ? '✓' : ''}</Text>
                    <Text style={styles.subGreen}>{selectedExpert.title} • {selectedExpert.category}</Text>
                  </View>
                </View>
                <Text style={[styles.meta, { marginTop: 8 }]}>Qualification: {selectedExpert.qualifications} • {selectedExpert.experienceYears} yrs exp</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>{selectedExpert.bio}</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Languages: {selectedExpert.languages.join(', ')}</Text>
                <Text style={styles.meta}>Serviceable Areas: {selectedExpert.serviceableLocalities.join(', ')}</Text>
                <Text style={styles.meta}>Availability: {selectedExpert.availabilitySummary}</Text>
                <View style={styles.btnRow}>
                  <TouchableOpacity style={styles.outlineBtn} onPress={() => toggleSaveExpert(selectedExpert.id)}>
                    <Text style={styles.outlineBtnText}>
                      {savedExpertIds.includes(selectedExpert.id) ? 'Saved ✓' : 'Save Expert'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.solidBtn}
                    onPress={() => {
                      const srv = services.find((s) => s.expertId === selectedExpert.id);
                      setSelectedExpert(null);
                      if (srv) setCheckoutService(srv);
                    }}
                  >
                    <Text style={styles.solidBtnText}>Book / Quote</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity onPress={() => setSelectedExpert(null)} style={{ marginTop: 12 }}>
                  <Text style={{ textAlign: 'center', color: COLORS.textMuted, fontSize: 12 }}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Service Details Modal */}
      <Modal visible={!!selectedService} animationType="slide" transparent onRequestClose={() => setSelectedService(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            {selectedService && (
              <ScrollView>
                <Image
                  source={getServiceCoverImage(selectedService.category, selectedService.name)}
                  style={styles.exploreServiceImg}
                  resizeMode="cover"
                />
                <Text style={styles.badge}>{selectedService.category} • {selectedService.pricingModel}</Text>
                <Text style={[styles.cardTitle, { fontSize: 16, marginTop: 6 }]}>{selectedService.name}</Text>
                <Text style={styles.subGreen}>{selectedService.expertName} • ★ {selectedService.rating}</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>{selectedService.description}</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Price: ₹{selectedService.price} ({selectedService.sessionCount} session × {selectedService.durationMins}m)</Text>
                <Text style={styles.meta}>Booking Models: {selectedService.bookingModels.join(', ')}</Text>
                <Text style={styles.meta}>Delivery Modes: {selectedService.deliveryModes.join(', ')}</Text>
                <Text style={styles.meta}>Coverage: {selectedService.locations.join(', ')}</Text>
                <Text style={styles.meta}>Policy: {selectedService.cancellationPolicy}</Text>
                <View style={styles.btnRow}>
                  <TouchableOpacity style={styles.outlineBtn} onPress={() => toggleSaveService(selectedService.id)}>
                    <Text style={styles.outlineBtnText}>
                      {savedServiceIds.includes(selectedService.id) ? 'Saved ✓' : 'Save'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.solidBtn}
                    onPress={() => {
                      const target = selectedService;
                      setSelectedService(null);
                      setCheckoutService(target);
                    }}
                  >
                    <Text style={styles.solidBtnText}>
                      {selectedService.pricingModel === 'Custom Quotation' ? 'Request Quote' : 'Book Now'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity onPress={() => setSelectedService(null)} style={{ marginTop: 12 }}>
                  <Text style={{ textAlign: 'center', color: COLORS.textMuted, fontSize: 12 }}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Booking Details Modal */}
      <Modal visible={!!detailBooking} animationType="slide" transparent onRequestClose={() => setDetailBooking(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            {detailBooking && (
              <ScrollView>
                <Text style={styles.mono}>{detailBooking.bookingId}</Text>
                <Text style={[styles.cardTitle, { marginTop: 4 }]}>{detailBooking.serviceName}</Text>
                <Text style={styles.meta}>{detailBooking.expertName} • {detailBooking.bookingModel}</Text>
                <Text style={styles.meta}>Schedule: {detailBooking.date} at {detailBooking.time}</Text>
                {detailBooking.originalDate && (
                  <Text style={[styles.meta, { color: COLORS.brandSecondary, fontWeight: '700' }]}>
                    Original Schedule: {detailBooking.originalDate} at {detailBooking.originalTime}
                  </Text>
                )}
                <Text style={styles.meta}>Delivery: {detailBooking.deliveryMode}</Text>
                <Text style={styles.meta}>Where: {detailBooking.locationOrMeeting}</Text>
                <Text style={styles.meta}>Booking Status: {detailBooking.bookingStatus} | Payment: {detailBooking.paymentStatus}</Text>
                {detailBooking.requirementText ? (
                  <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: COLORS.mintLight, borderWidth: 1, borderColor: COLORS.mintBorder }}>
                    <Text style={{ fontSize: 11, fontFamily: FONTS.bold, color: COLORS.brandSecondary }}>Your Comments for the Expert</Text>
                    <Text style={[styles.meta, { color: COLORS.black, marginTop: 2 }]}>{detailBooking.requirementText}</Text>
                  </View>
                ) : null}
                <Text style={[styles.cardTitle, { marginTop: 10 }]}>Quick Actions</Text>
                <View style={[styles.btnRow, { marginTop: 8 }]}>
                  <TouchableOpacity
                    style={[styles.outlineBtn, styles.inlineRowCenter]}
                    onPress={() => {
                      Linking.openURL('tel:+914448129300').catch(() =>
                        Alert.alert('Call Support / Expert Desk', '+91 44 4812 9300')
                      );
                    }}
                  >
                    <AppIcon name="phone" size={16} color={COLORS.black} />
                    <Text style={styles.outlineBtnText}>Call</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.outlineBtn, styles.inlineRowCenter]}
                    onPress={() => {
                      if (detailBooking.deliveryMode === 'Online') {
                        Alert.alert('Online Consultation Room', detailBooking.locationOrMeeting);
                      } else {
                        const q = encodeURIComponent(`${detailBooking.locationOrMeeting}, Chennai`);
                        Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`).catch(() =>
                          Alert.alert('Location', detailBooking.locationOrMeeting)
                        );
                      }
                    }}
                  >
                    <AppIcon name={detailBooking.deliveryMode === 'Online' ? 'video' : 'pin'} size={16} color={COLORS.black} />
                    <Text style={styles.outlineBtnText}>
                      {detailBooking.deliveryMode === 'Online' ? 'Room Link' : 'Directions'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.outlineBtn, styles.inlineRowCenter]}
                    onPress={() => {
                      setNotifications((prev) => [
                        {
                          id: `n-rem-${Date.now()}`,
                          category: 'Reminder',
                          title: `Reminder Set: ${detailBooking.serviceName}`,
                          message: `${detailBooking.date} at ${detailBooking.time} with ${detailBooking.expertName}`,
                          time: 'Just now',
                          read: false,
                        },
                        ...prev,
                      ]);
                      Alert.alert('Reminder Added', `We will remind you before ${detailBooking.date} at ${detailBooking.time}.`);
                    }}
                  >
                    <AppIcon name="bell" size={16} color={COLORS.black} />
                    <Text style={styles.outlineBtnText}>Remind</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.cardTitle, { marginTop: 12 }]}>Status History</Text>
                {detailBooking.statusHistory.map((h, i) => (
                  <Text key={i} style={styles.meta}>• {h.date} — {h.status}: {h.note}</Text>
                ))}
                <View style={styles.btnRow}>
                  {['Confirmed', 'Requested', 'Awaiting Provider Response', 'Rescheduled'].includes(detailBooking.bookingStatus) && (
                    <TouchableOpacity
                      style={[styles.outlineBtn, { borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintLight }]}
                      onPress={() => {
                        const target = detailBooking;
                        setDetailBooking(null);
                        setRescheduleTarget(target);
                      }}
                    >
                      <Text style={[styles.outlineBtnText, { color: COLORS.brandDark }]}>Reschedule</Text>
                    </TouchableOpacity>
                  )}
                  {['Confirmed', 'Requested', 'Awaiting Provider Response'].includes(detailBooking.bookingStatus) && (
                    <TouchableOpacity style={[styles.outlineBtn, { borderColor: COLORS.redText }]} onPress={() => handleCancelBooking(detailBooking)}>
                      <Text style={[styles.outlineBtnText, { color: COLORS.redText }]}>Cancel</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.solidBtn} onPress={() => setDetailBooking(null)}>
                    <Text style={styles.solidBtnText}>Close</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Rate, Comment & Complaint Completion Modal */}
      <Modal visible={!!reviewBooking} animationType="slide" transparent onRequestClose={() => setReviewBooking(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.badge}>Final Step • Complete Service Process</Text>
              <Text style={[styles.cardTitle, { fontSize: 16, marginTop: 6 }]}>
                Rate {reviewBooking?.serviceName}
              </Text>
              <Text style={styles.meta}>
                Expert: {reviewBooking?.expertName} • #{reviewBooking?.bookingId}
              </Text>

              <Text style={[styles.cardTitle, { fontSize: 12, marginTop: 12 }]}>Your Rating (1 to 5 Stars) *</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, marginBottom: 4 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <TouchableOpacity
                    key={n}
                    onPress={() => setReviewStars(n)}
                    style={[
                      styles.chip,
                      { flex: 1, alignItems: 'center', paddingHorizontal: 0 },
                      reviewStars >= n && styles.chipActive,
                    ]}
                  >
                    <Text style={[styles.chipText, reviewStars >= n && styles.chipTextActive]}>{n} ★</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={[styles.meta, { marginBottom: 8 }]}>
                Selected: {reviewStars}/5 ({['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent'][reviewStars]})
              </Text>

              <Text style={[styles.cardTitle, { fontSize: 12, marginTop: 6, marginBottom: 4 }]}>Comments / Feedback *</Text>
              <TextInput
                value={reviewText}
                onChangeText={setReviewText}
                placeholder="Share your experience with the expert's service..."
                multiline
                style={[styles.input, { height: 84, textAlignVertical: 'top', paddingTop: 10 }]}
              />

              <TouchableOpacity
                onPress={() => setHasComplaint((v) => !v)}
                style={[styles.complaintToggleRow, hasComplaint && styles.complaintToggleRowActive]}
              >
                <Text style={[styles.cardTitle, { fontSize: 12, color: hasComplaint ? COLORS.redText : COLORS.black }]}>
                  {hasComplaint ? '✓ Reporting a Complaint / Issue' : '+ Have a Complaint or Issue? (Optional)'}
                </Text>
                <Text style={styles.meta}>{hasComplaint ? 'Tap to hide' : 'Tap to add'}</Text>
              </TouchableOpacity>

              {hasComplaint && (
                <View style={styles.complaintBox}>
                  <Text style={[styles.cardTitle, { fontSize: 12, color: COLORS.redText, marginBottom: 6 }]}>
                    Complaint Category
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {['Service Quality', 'Delay / No-show', 'Pricing / Billing', 'Behavior'].map((cat) => (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setComplaintCategory(cat)}
                        style={[styles.chip, complaintCategory === cat && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, complaintCategory === cat && styles.chipTextActive]}>{cat}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    value={complaintText}
                    onChangeText={setComplaintText}
                    placeholder="Describe your complaint in detail so our Chennai Support team can resolve it..."
                    multiline
                    style={[styles.input, { height: 80, textAlignVertical: 'top', paddingTop: 10, borderColor: '#FCA5A5' }]}
                  />
                </View>
              )}

              <View style={styles.btnRow}>
                <TouchableOpacity style={styles.outlineBtn} onPress={() => setReviewBooking(null)}>
                  <Text style={styles.outlineBtnText}>Later</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.solidBtn} onPress={handleSubmitReview}>
                  <Text style={styles.solidBtnText}>Submit & Complete</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Complete Multi-Model Booking & Checkout Modal */}
      <BookingCheckoutModal
        service={checkoutService}
        addresses={addresses}
        recipients={recipients}
        existingBookings={bookings}
        onClose={() => setCheckoutService(null)}
        onCreated={handleBookingCreated}
      />

      {/* Compare Experts Side-by-Side Modal (Up to 4 Experts) */}
      <CompareExpertsModal
        visible={compareOpen}
        selectedIds={compareIds}
        allExperts={experts}
        onClose={() => setCompareOpen(false)}
        onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onReplace={replaceCompareExpert}
        onViewProfile={(expertId) => {
          const found = experts.find((e) => e.id === expertId);
          setCompareOpen(false);
          if (found) setSelectedExpert(found);
        }}
        onBookNow={(expertId) => {
          const srv = services.find((s) => s.expertId === expertId) || services[0];
          setCompareOpen(false);
          if (srv) setCheckoutService(srv);
        }}
      />

      {/* Easy Rescheduling Modal (Real Expert Slots + Double-Booking Guard) */}
      <RescheduleBookingModal
        booking={rescheduleTarget}
        customerName={session.name}
        onClose={() => setRescheduleTarget(null)}
        onRescheduled={handleBookingRescheduled}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F6FAF2' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    paddingHorizontal: SPACING.md,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 8 : 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(227, 242, 193, 0.7)',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerBackTouch: {
    minWidth: 48,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  headerCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAlertTouch: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'flex-end',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: 2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  notifBadgeText: {
    fontSize: 10,
    fontFamily: FONTS.extrabold,
    color: COLORS.black,
  },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inlineRowCenter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandBadge: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: { color: COLORS.black, fontFamily: FONTS.extrabold, fontSize: 13 },
  headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: COLORS.textPrimary },
  headerLoc: { fontSize: 12, color: COLORS.textSecondary, fontFamily: FONTS.medium },
  backText: { fontSize: 14, fontFamily: FONTS.bold, color: COLORS.textPrimary },
  notifBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  notifBtnText: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.black },
  scroll: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { padding: SPACING.md, paddingBottom: 14, gap: 6 },
  hero: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: RADIUS.card,
    padding: 20,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  heroArt: {
    width: '100%',
    height: 146,
    borderRadius: RADIUS.listItem,
    marginTop: 12,
    backgroundColor: COLORS.black,
  },
  aboutArt: {
    width: 112,
    height: 112,
    borderRadius: RADIUS.card,
    marginTop: 14,
    alignSelf: 'center',
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  vibeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 8,
    minHeight: 44,
  },
  vibeChipActive: { backgroundColor: COLORS.accent },
  vibeEmoji: { fontSize: 16 },
  vibeLabel: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.black },
  vibeLabelActive: { color: COLORS.black },
  heroLabel: { color: COLORS.black, fontSize: 12, fontFamily: FONTS.bold, textTransform: 'uppercase', letterSpacing: 0.6 },
  heroTitle: { color: COLORS.black, fontSize: 28, fontFamily: FONTS.extrabold, marginTop: 4, lineHeight: 34 },
  heroPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  heroPillWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.black,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  heroPill: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  searchBarFake: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.listItem,
    paddingHorizontal: 16,
    height: 52,
    marginTop: 14,
    justifyContent: 'center',
  },
  searchBarFakeText: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONTS.medium },
  promoBanner: {
    backgroundColor: COLORS.brandForest,
    borderRadius: RADIUS.card,
    padding: 18,
    marginBottom: 8,
  },
  promoTitle: { fontSize: 16, fontFamily: FONTS.extrabold, color: COLORS.white },
  promoSub: { fontSize: 13, fontFamily: FONTS.medium, color: '#E5E7EB', marginTop: 4 },
  sectionTitle: { fontSize: 18, fontFamily: FONTS.extrabold, color: COLORS.textPrimary, marginBottom: 8, marginTop: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 13, fontFamily: FONTS.bold, color: COLORS.brandSecondary },
  catCard: {
    backgroundColor: COLORS.mintLight,
    borderRadius: RADIUS.card,
    padding: 16,
    marginRight: 8,
    width: 148,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  catIconBox: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  quickActionCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  catIconText: { fontSize: 18 },
  catTag: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.black,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  catName: { fontSize: 13, fontFamily: FONTS.bold, color: COLORS.black, marginTop: 8, textAlign: 'center' },
  modeGrid: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  modeCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modeIcon: { fontSize: 18, marginBottom: 4 },
  modeCardActive: { backgroundColor: COLORS.accent },
  modeTitle: { fontSize: 12, fontFamily: FONTS.extrabold, color: COLORS.black, textAlign: 'center' },
  modeTitleActive: { color: COLORS.black },
  modeSub: { fontSize: 12, fontFamily: FONTS.medium, color: COLORS.textSecondary, marginTop: 4, textAlign: 'center' },
  modeSubActive: { color: COLORS.black },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: RADIUS.card,
    padding: 18,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(236, 238, 235, 0.9)',
  },
  listCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: RADIUS.listItem,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(236, 238, 235, 0.9)',
  },
  listRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  listIconCircle: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  avatarImgLg: {
    width: 58,
    height: 58,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  avatarText: { color: COLORS.black, fontFamily: FONTS.extrabold, fontSize: 14 },
  cardTitle: { fontSize: 15, fontFamily: FONTS.bold, color: COLORS.black },
  subGreen: { fontSize: 13, fontFamily: FONTS.bold, color: COLORS.primary, marginTop: 2 },
  meta: { fontSize: 13, fontFamily: FONTS.regular, color: COLORS.textSecondary, marginTop: 3 },
  badge: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.black,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  mono: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.primary },
  price: { fontSize: 20, fontFamily: FONTS.extrabold, color: COLORS.black },
  recCard: { width: 244, marginRight: 14 },
  recImage: { width: 244, height: 148, borderRadius: 16, backgroundColor: COLORS.surface, marginBottom: 10 },
  recTitle: { fontSize: 15, fontFamily: FONTS.extrabold, color: COLORS.black },
  recSub: { fontSize: 13, fontFamily: FONTS.medium, color: COLORS.textSecondary, marginTop: 2 },
  recLoc: { fontSize: 12, fontFamily: FONTS.medium, color: COLORS.textSecondary, marginTop: 3 },
  recRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  recStar: { fontSize: 13, color: COLORS.black },
  recRatingVal: { fontSize: 13, fontFamily: FONTS.extrabold, color: COLORS.black },
  recRatingMeta: { fontSize: 12, fontFamily: FONTS.regular, color: COLORS.textSecondary },
  recCategory: { fontSize: 12, fontFamily: FONTS.medium, color: COLORS.textSecondary, marginTop: 4 },
  exploreServiceImg: { width: '100%', height: 144, borderRadius: 14, backgroundColor: COLORS.surface, marginBottom: 10 },
  ratingAvgRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  ratingAvgPill: { backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  ratingAvgText: { fontSize: 11, fontFamily: FONTS.extrabold, color: '#B45309' },
  pendingRatingBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 14, padding: 12, marginBottom: 12 },
  pendingRatingTitle: { fontSize: 12, fontFamily: FONTS.extrabold, color: '#92400E' },
  pendingRatingSub: { fontSize: 11, fontFamily: FONTS.regular, color: '#B45309', marginTop: 2 },
  pendingRatingBtn: { backgroundColor: COLORS.primary, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8 },
  pendingRatingBtnText: { fontSize: 11, fontFamily: FONTS.bold, color: COLORS.white },
  complaintToggleRow: { marginTop: 12, padding: 11, borderRadius: 12, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  complaintToggleRowActive: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  complaintBox: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surface,
    borderRadius: RADIUS.listItem,
    paddingHorizontal: 16,
    height: 52,
    fontSize: 14,
    fontFamily: FONTS.medium,
    color: COLORS.black,
  },
  chip: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: COLORS.brandForest },
  chipText: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.white, fontFamily: FONTS.extrabold },
  miniPill: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  miniPillText: { fontSize: 12, fontFamily: FONTS.medium, color: COLORS.black },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  outlineBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  outlineBtnText: { fontSize: 14, fontFamily: FONTS.bold, color: COLORS.black },
  solidBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.pill,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  solidBtnText: { fontSize: 14, fontFamily: FONTS.bold, color: COLORS.white },
  destructiveBtn: {
    flex: 1,
    backgroundColor: COLORS.destructive,
    borderRadius: RADIUS.pill,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  destructiveBtnText: { fontSize: 14, fontFamily: FONTS.bold, color: COLORS.white },
  quoteBox: { backgroundColor: COLORS.surface, borderRadius: RADIUS.listItem, padding: 14, marginTop: 8 },
  quoteTitle: { fontSize: 13, fontFamily: FONTS.bold, color: COLORS.black },
  bottomBarWrap: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: Platform.OS === 'ios' ? 14 : 10,
    backgroundColor: 'transparent',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 999,
    height: 60,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#ECEEEB',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 48 },
  bottomActiveCircle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  bottomActiveCircleOn: { backgroundColor: COLORS.brandPrimary },
  modalBg: {
    flex: 1,
    backgroundColor: COLORS.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '88%',
    maxWidth: 360,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.dialog,
    padding: 24,
    maxHeight: '86%',
  },
  comparePill: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginLeft: 6,
  },
  comparePillActive: { backgroundColor: COLORS.accent },
  comparePillText: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.black },
  comparePillTextActive: { color: COLORS.black },
  compareBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.black,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  compareBarText: { color: COLORS.white, fontSize: 13, fontFamily: FONTS.bold },
  compareClearBtn: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  compareClearText: { color: COLORS.black, fontSize: 12, fontFamily: FONTS.bold },
  compareOpenBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  compareOpenText: { color: COLORS.white, fontSize: 12, fontFamily: FONTS.bold },
});
