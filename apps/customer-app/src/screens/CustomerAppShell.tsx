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
  Platform,
  StatusBar,
} from 'react-native';
import { COLORS, SHADOW } from '../theme';
import {
  CHENNAI_LOCALITIES,
  CATEGORIES,
  PUBLIC_EXPERTS,
  APPROVED_SERVICES,
  INITIAL_BOOKINGS,
  INITIAL_ADDRESSES,
  INITIAL_NOTIFICATIONS,
  INITIAL_REVIEWS,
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
import { BookingCheckoutModal } from '../components/BookingCheckoutModal';
import { CompareExpertsModal } from '../components/CompareExpertsModal';
import { RescheduleBookingModal } from '../components/RescheduleBookingModal';
import { apiFetch, loginCustomerJwt } from '../services/apiClient';
import { RpmLogo } from '../components/RpmLogo';

function getCategoryGlyph(categoryName: string): string {
  const c = categoryName.toLowerCase();
  if (c.includes('legal')) return '⚖️';
  if (c.includes('business') || c.includes('tax') || c.includes('finance')) return '💼';
  if (c.includes('tech') || c.includes('cloud') || c.includes('software')) return '💻';
  if (c.includes('edu') || c.includes('tutor') || c.includes('exam')) return '🎓';
  if (c.includes('career') || c.includes('coach')) return '🧭';
  return '✨';
}

const HERO_IMG = require('../../assets/images/rpm-hero-experts.jpg');
const TRUST_IMG = require('../../assets/images/rpm-verified-trust.jpg');

type BottomTab = 'home' | 'explore' | 'bookings' | 'saved' | 'profile';
type ProfileSubScreen = null | 'notifications' | 'addresses' | 'support' | 'receipts' | 'privacy' | 'about';

interface Props {
  session: CustomerSession;
  onUpdateSession: (patch: Partial<CustomerSession>) => void;
  onLogout: () => void;
}

export function CustomerAppShell({ session, onUpdateSession, onLogout }: Props) {
  const [activeTab, setActiveTab] = useState<BottomTab>('home');
  const [subScreen, setSubScreen] = useState<ProfileSubScreen>(null);
  const [activeVibe, setActiveVibe] = useState<string>('✨');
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

  // Marketplace interactive state (synced live from shared /api/v1/public/* & /api/v1/state)
  const [experts, setExperts] = useState<PublicExpert[]>(PUBLIC_EXPERTS);
  const [services, setServices] = useState<ServiceOffering[]>(APPROVED_SERVICES);
  const [liveExpertise, setLiveExpertise] = useState<Array<{ id: string; name: string; categoryName: string; description?: string; displayOrder?: number }>>([]);
  const [bookings, setBookings] = useState<CustomerBooking[]>(INITIAL_BOOKINGS);
  const [addresses, setAddresses] = useState(INITIAL_ADDRESSES);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [reviews, setReviews] = useState(INITIAL_REVIEWS);
  const [tickets, setTickets] = useState(INITIAL_TICKETS);

  const [savedExpertIds, setSavedExpertIds] = useState<string[]>(['prv-1']);
  const [savedServiceIds, setSavedServiceIds] = useState<string[]>(['srv-1', 'srv-3']);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(['srv-1', 'srv-2']);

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

  // Review modal
  const [reviewBooking, setReviewBooking] = useState<CustomerBooking | null>(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewText, setReviewText] = useState('');

  // Address & Support forms
  const [newAddrLine, setNewAddrLine] = useState('');
  const [newAddrLocality, setNewAddrLocality] = useState(CHENNAI_LOCALITIES[0].locality);
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [pushNotifEnabled, setPushNotifEnabled] = useState(true);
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

  // Authenticate with shared API (JWT) & poll live booking/quote updates from Expertise App & Admin Panel
  useEffect(() => {
    let active = true;
    loginCustomerJwt(session.email, session.name).catch(() => {});

    const syncFromBackend = async () => {
      try {
        const [publicProviders, publicServices, publicExpertise, remote, publicAbout] = await Promise.all([
          apiFetch<Array<Record<string, unknown>>>('/api/v1/public/providers').catch(() => null),
          apiFetch<Array<Record<string, unknown>>>('/api/v1/public/services').catch(() => null),
          apiFetch<Array<{ id: string; name: string; categoryName: string; description?: string; displayOrder?: number }>>('/api/v1/public/expertise').catch(() => null),
          apiFetch<{ bookings?: Array<Record<string, unknown>> }>('/api/v1/state').catch(() => null),
          apiFetch<typeof aboutInfo>('/api/v1/public/about').catch(() => null),
        ]);
        if (!active) return;

        if (publicAbout && publicAbout.companyName) {
          setAboutInfo((prev) => ({ ...prev, ...publicAbout }));
        }

        if (Array.isArray(publicExpertise)) {
          setLiveExpertise(publicExpertise);
        }

        // 1. Sync ONLY Admin-Approved & Active Public Experts (with real uploaded photo & qualifications; NO private docs)
        if (Array.isArray(publicProviders) && publicProviders.length > 0) {
          setExperts((prev) => {
            const byId = new Map(prev.map((e) => [e.id, e]));
            for (const rp of publicProviders) {
              const id = String(rp.id);
              const existing = byId.get(id);
              const photoUrl = typeof rp.profilePhotoUrl === 'string' ? rp.profilePhotoUrl : undefined;
              if (existing) {
                byId.set(id, {
                  ...existing,
                  profilePhotoUrl: photoUrl || existing.profilePhotoUrl,
                  qualifications: (rp.qualifications as string) || existing.qualifications,
                  rating: rp.rating ? Number(rp.rating) : existing.rating,
                  reviewsCount: rp.reviewsCount !== undefined ? Number(rp.reviewsCount) : existing.reviewsCount,
                });
              } else {
                const name = String(rp.name || 'Verified Expert');
                byId.set(id, {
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
                  rating: Number(rp.rating) || 5.0,
                  reviewsCount: Number(rp.reviewsCount) || 0,
                  serviceableLocalities: Array.isArray(rp.serviceableLocalities) ? (rp.serviceableLocalities as string[]) : ['Adyar'],
                  providerLocation: String(rp.providerLocation || 'Chennai, Tamil Nadu'),
                  deliveryModes: ['Online', 'At Provider Location'],
                  availabilitySummary: 'Mon–Sat • 10:00 AM – 06:00 PM',
                  startingPrice: 1500,
                  recommended: true,
                });
              }
            }
            return Array.from(byId.values());
          });
        }

        // 2. Sync ONLY Admin-Approved & Published Services
        if (Array.isArray(publicServices) && publicServices.length > 0) {
          setServices((prev) => {
            const byId = new Map(prev.map((s) => [s.id, s]));
            for (const rs of publicServices) {
              const id = String(rs.id);
              if (!byId.has(id)) {
                byId.set(id, {
                  id,
                  code: String(rs.code || `SRV-CHN-${id.slice(-3)}`),
                  name: String(rs.name || 'Approved Service'),
                  description: String(rs.description || ''),
                  category: String(rs.category || 'Legal Services'),
                  expertiseArea: String(rs.expertiseArea || 'General Advisory'),
                  expertId: String(rs.providerId || 'prv-1'),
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
                  rating: 4.9,
                  featured: true,
                });
              }
            }
            return Array.from(byId.values());
          });
        }

        // 3. Sync Booking & Quotation Status Updates
        if (Array.isArray(remote?.bookings)) {
          setBookings((prev) => {
            const byRef = new Map(prev.map((b) => [b.bookingId, b]));
            for (const rb of remote.bookings!) {
              const ref = String(rb.bookingId || rb.id);
              const existing = byRef.get(ref);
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
                });
              }
            }
            return Array.from(byRef.values());
          });
        }
      } catch {
        // Keep local state if API unreachable
      }
    };
    syncFromBackend();
    const timer = setInterval(syncFromBackend, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [session.email, session.name]);

  const openServiceDetails = (srv: ServiceOffering) => {
    setSelectedService(srv);
    setRecentlyViewedIds((prev) => [srv.id, ...prev.filter((id) => id !== srv.id)].slice(0, 4));
  };

  const toggleSaveExpert = (id: string) => {
    setSavedExpertIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSaveService = (id: string) => {
    setSavedServiceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = services.filter((s) => {
      if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
      if (deliveryFilter !== 'All' && !s.deliveryModes.includes(deliveryFilter)) return false;
      if (pricingFilter !== 'All' && s.pricingModel !== pricingFilter) return false;
      if (
        q &&
        !`${s.name} ${s.category} ${s.expertiseArea} ${s.expertName} ${s.description}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    if (sortBy === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [services, searchQuery, categoryFilter, deliveryFilter, pricingFilter, sortBy]);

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

  const handleBookingCreated = (newBk: CustomerBooking) => {
    setBookings((prev) => [newBk, ...prev]);
    apiFetch('/api/v1/bookings', {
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
        locationOrMeeting: newBk.locationOrMeeting,
        instructions: newBk.requirementText || '',
        totalAmount: newBk.totalAmount,
      }),
    }).catch(() => {});
    setNotifications((prev) => [
      {
        id: `n-${Date.now()}`,
        category: newBk.bookingModel === 'Quotation Request' ? 'Quotation' : 'Booking Confirmed',
        title: `${newBk.bookingId}: ${newBk.serviceName}`,
        message: `${newBk.bookingStatus} • Payment: ${newBk.paymentStatus}`,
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

  const handleCancelBooking = (bk: CustomerBooking) => {
    apiFetch(`/api/v1/bookings/${bk.bookingId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        bookingStatus: 'Cancelled',
        paymentStatus: bk.paymentStatus === 'Collected' ? 'Refunded' : bk.paymentStatus,
        actor: session.name,
        role: 'Customer',
        reason: 'Cancelled by customer under platform policy',
      }),
    }).catch(() => {});
    setBookings((prev) =>
      prev.map((item) =>
        item.id === bk.id
          ? {
              ...item,
              bookingStatus: 'Cancelled',
              paymentStatus: item.paymentStatus === 'Collected' ? 'Refunded' : item.paymentStatus,
              statusHistory: [
                ...item.statusHistory,
                { date: '09 Dec 2026, Just now', status: 'Cancelled', note: 'Cancelled under platform policy.' },
              ],
            }
          : item
      )
    );
    setDetailBooking(null);
    Alert.alert('Booking Cancelled', `${bk.bookingId} cancelled under policy.`);
  };

  const handleSubmitReview = () => {
    if (!reviewBooking || !reviewText.trim()) {
      Alert.alert('Validation', 'Please write brief feedback for your completed service.');
      return;
    }
    setReviews((prev) => [
      {
        id: `rev-${Date.now()}`,
        serviceId: reviewBooking.serviceId,
        expertId: reviewBooking.expertId,
        customerName: session.name,
        rating: reviewStars,
        comment: reviewText.trim(),
        date: '09 Dec 2026',
      },
      ...prev,
    ]);
    apiFetch('/api/v1/reviews', {
      method: 'POST',
      body: JSON.stringify({
        bookingId: reviewBooking.bookingId,
        providerId: reviewBooking.expertId,
        customerName: session.name,
        rating: reviewStars,
        comment: reviewText.trim(),
      }),
    }).catch(() => {});
    setBookings((prev) => prev.map((b) => (b.id === reviewBooking.id ? { ...b, reviewed: true } : b)));
    setReviewBooking(null);
    setReviewText('');
    Alert.alert('Thank You', 'Your review has been published.');
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {subScreen ? (
          <TouchableOpacity onPress={() => setSubScreen(null)}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.brandRow}>
            <RpmLogo variant="light" compact size="sm" />
            <View>
              <Text style={styles.headerTitle}>RPM</Text>
              <Text style={styles.headerLoc}>📍 {session.locality}, {session.city} ({session.pincode})</Text>
            </View>
          </View>
        )}
      </View>

      <TouchableOpacity
        onPress={() => setSubScreen('notifications')}
        style={styles.notifBtn}
      >
        <Text style={styles.notifBtnText}>Alerts {unreadCount > 0 ? `(${unreadCount})` : ''}</Text>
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
            <RpmLogo variant="dark" size="md" subtitle="SERVICES MARKETPLACE" />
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
            <Text style={[styles.meta, { marginTop: 6 }]}>📍 {aboutInfo.address}</Text>
            <Text style={[styles.meta, { marginTop: 5 }]}>📞 Helpline: {aboutInfo.helpline}</Text>
            <Text style={[styles.meta, { marginTop: 5 }]}>📱 Support Desk: {aboutInfo.supportPhone}</Text>
            <Text style={[styles.meta, { marginTop: 5 }]}>✉️ Email: {aboutInfo.email}</Text>
            <Text style={[styles.meta, { marginTop: 5 }]}>🌐 Website: {aboutInfo.website}</Text>
            <Text style={[styles.meta, { marginTop: 5 }]}>🕒 Support Hours: {aboutInfo.supportHours}</Text>
          </View>

          <View style={[styles.card, { alignItems: 'center' }]}>
            <Text style={styles.meta}>RPM Customer App • v1.0.0</Text>
            <Text style={[styles.meta, { marginTop: 2 }]}>© 2026 RPM Services Marketplace. All rights reserved.</Text>
          </View>
        </ScrollView>
      );
    }

    // 1. HOME TAB
    if (activeTab === 'home') {
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>👋 Hello, {session.name} • 📍 {session.locality}, {session.city}</Text>
            <Text style={styles.heroTitle}>Find Verified Experts & Services ✨</Text>
            <Image source={HERO_IMG} style={styles.heroArt} resizeMode="cover" />
            <View style={styles.heroPillsRow}>
              <Text style={styles.heroPill}>🛡️ Verified Experts</Text>
              <Text style={styles.heroPill}>⚡ Instant & Scheduled</Text>
              <Text style={styles.heroPill}>⭐ 4.9 Rated</Text>
            </View>
            <TouchableOpacity
              style={styles.searchBarFake}
              onPress={() => setActiveTab('explore')}
            >
              <Text style={styles.searchBarFakeText}>🔍 Search services, areas of expertise, experts...</Text>
            </TouchableOpacity>
          </View>

          {/* Interactive Emoji Quick Explore Strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
            {[
              { emoji: '🔥', label: 'Trending', cat: 'All' },
              { emoji: '⚖️', label: 'Legal', cat: 'Legal Services' },
              { emoji: '💼', label: 'Business', cat: 'Business Consulting' },
              { emoji: '💻', label: 'Tech', cat: 'Technology & IT' },
              { emoji: '🎓', label: 'Coaching', cat: 'Career & Education' },
            ].map((item) => {
              const selected = activeVibe === item.emoji;
              return (
                <TouchableOpacity
                  key={item.label}
                  onPress={() => triggerEmojiBounce(item.emoji, item.cat)}
                  style={[styles.vibeChip, selected && styles.vibeChipActive]}
                >
                  <Animated.Text style={[styles.vibeEmoji, selected && { transform: [{ scale: emojiBounce }] }]}>
                    {item.emoji}
                  </Animated.Text>
                  <Text style={[styles.vibeLabel, selected && styles.vibeLabelActive]}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Promo Banner */}
          <View style={styles.promoBanner}>
            <Text style={styles.promoTitle}>🎉 Chennai Launch Offer • Code: CHENNAI10</Text>
            <Text style={styles.promoSub}>Save 10% (up to ₹300) on scheduled or package advisory bookings.</Text>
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
                { mode: 'Online', icon: '🎥', title: 'Online', sub: 'Video / Audio' },
                { mode: 'At Provider Location', icon: '🏢', title: 'At Provider Location', sub: 'Visit Expert' },
                { mode: 'At Customer Location', icon: '🏠', title: 'At Customer Location', sub: 'Expert Visits You' },
              ] as { mode: DeliveryMode; icon: string; title: string; sub: string }[]
            ).map((item) => {
              const active = deliveryFilter === item.mode;
              return (
                <TouchableOpacity
                  key={item.mode}
                  onPress={() => setDeliveryFilter(active ? 'All' : item.mode)}
                  style={[styles.modeCard, active && styles.modeCardActive]}
                >
                  <Text style={styles.modeIcon}>{item.icon}</Text>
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
            {(liveExpertise.length > 0
              ? liveExpertise
              : CATEGORIES.map((c) => ({ id: c.id, name: c.name, categoryName: c.shortTag }))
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
                  <Text style={styles.catIconText}>{getCategoryGlyph(expItem.categoryName || expItem.name)}</Text>
                </View>
                <Text style={styles.catTag} numberOfLines={1}>{expItem.categoryName}</Text>
                <Text style={styles.catName} numberOfLines={2}>{expItem.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Recommended Experts */}
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Recommended Verified Experts</Text>
            <TouchableOpacity onPress={() => setCompareOpen(true)}>
              <Text style={styles.link}>⚖️ Compare ({compareIds.length}/4)</Text>
            </TouchableOpacity>
          </View>
          {experts.filter(
            (e) => e.recommended && (deliveryFilter === 'All' || e.deliveryModes.includes(deliveryFilter))
          ).map((exp) => {
            const hasRealPhoto = Boolean(exp.profilePhotoUrl && !exp.profilePhotoUrl.startsWith('data:image/svg'));
            const isComparing = compareIds.includes(exp.id);
            return (
              <TouchableOpacity key={exp.id} style={styles.card} onPress={() => setSelectedExpert(exp)}>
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

          {/* Featured Services */}
          <Text style={styles.sectionTitle}>Featured Services in {session.locality}</Text>
          {services.filter(
            (s) => s.featured && (deliveryFilter === 'All' || s.deliveryModes.includes(deliveryFilter))
          ).map((srv) => (
            <TouchableOpacity key={srv.id} style={styles.card} onPress={() => openServiceDetails(srv)}>
              <View style={styles.rowBetween}>
                <Text style={styles.badge}>{srv.pricingModel}</Text>
                <Text style={styles.price}>₹{srv.price}</Text>
              </View>
              <Text style={[styles.cardTitle, { marginTop: 6 }]}>{srv.name}</Text>
              <Text style={styles.meta}>{srv.expertName} • {srv.durationMins} mins • {srv.deliveryModes.join(' / ')}</Text>
            </TouchableOpacity>
          ))}

          {/* Recently Viewed */}
          {recentlyViewedIds.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Recently Viewed</Text>
              {APPROVED_SERVICES.filter((s) => recentlyViewedIds.includes(s.id)).map((srv) => (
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
            {['All', ...CATEGORIES.map((c) => c.name)].map((cat) => (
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
                <View style={styles.rowBetween}>
                  <Text style={styles.badge}>{srv.category} • {srv.pricingModel}</Text>
                  <Text style={styles.price}>₹{srv.price}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 6 }]}>{srv.name}</Text>
                <Text style={styles.meta}>{srv.expertName} • ★ {srv.rating} • {srv.durationMins} mins</Text>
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
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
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
                  <Text style={styles.badge}>{bk.bookingStatus}</Text>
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
                  {bk.bookingStatus === 'Completed' && !bk.reviewed && (
                    <TouchableOpacity style={styles.solidBtn} onPress={() => setReviewBooking(bk)}>
                      <Text style={styles.solidBtnText}>Leave Review</Text>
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
                <TouchableOpacity style={{ flex: 1 }} onPress={() => setSelectedExpert(exp)}>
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
          { label: 'Saved Addresses & Chennai Coverage', screen: 'addresses' as ProfileSubScreen },
          { label: 'Payment & Receipt History', screen: 'receipts' as ProfileSubScreen },
          { label: 'Customer Support & FAQs', screen: 'support' as ProfileSubScreen },
          { label: 'Notifications & Alerts', screen: 'notifications' as ProfileSubScreen },
          { label: 'Privacy & Account Settings', screen: 'privacy' as ProfileSubScreen },
          { label: 'About RPM & Contact Us', screen: 'about' as ProfileSubScreen },
        ].map((item) => (
          <TouchableOpacity key={item.label} style={styles.card} onPress={() => setSubScreen(item.screen)}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{item.label}</Text>
              <Text style={styles.link}>Open →</Text>
            </View>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[styles.outlineBtn, { borderColor: COLORS.redText, marginTop: 10 }]} onPress={onLogout}>
          <Text style={[styles.outlineBtnText, { color: COLORS.redText }]}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  return (
    <View style={styles.root}>
      {renderHeader()}
      <Animated.View style={{ flex: 1, opacity: screenFade, transform: [{ translateY: screenSlide }] }}>
        {renderContent()}
      </Animated.View>

      {/* Floating Compare Experts Bar (keeps 5-tab bottom navigation unchanged) */}
      {compareIds.length > 0 && (
        <View style={styles.compareBar}>
          <Text style={styles.compareBarText}>⚖️ {compareIds.length}/4 Experts Selected</Text>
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

      {/* FIVE PERSISTENT BOTTOM TABS: HOME | EXPLORE | BOOKINGS | SAVED | PROFILE */}
      <View style={styles.bottomBar}>
        {(
          [
            { key: 'home', label: 'HOME', icon: '🏠' },
            { key: 'explore', label: 'EXPLORE', icon: '🧭' },
            { key: 'bookings', label: 'BOOKINGS', icon: '📅' },
            { key: 'saved', label: 'SAVED', icon: '💚' },
            { key: 'profile', label: 'PROFILE', icon: '👤' },
          ] as { key: BottomTab; label: string; icon: string }[]
        ).map((tab) => {
          const active = activeTab === tab.key && !subScreen;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.bottomItem}
              onPress={() => {
                setSubScreen(null);
                setActiveTab(tab.key);
              }}
            >
              <View style={[styles.bottomDot, active && styles.bottomDotActive]} />
              <Text style={{ fontSize: active ? 17 : 15 }}>{tab.icon}</Text>
              <Text style={[styles.bottomLabel, active && styles.bottomLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Public Expert Profile Modal */}
      <Modal visible={!!selectedExpert} animationType="slide" transparent>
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
      <Modal visible={!!selectedService} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            {selectedService && (
              <ScrollView>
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
      <Modal visible={!!detailBooking} animationType="slide" transparent>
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
                <Text style={[styles.cardTitle, { marginTop: 10 }]}>Status History</Text>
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

      {/* Review Modal */}
      <Modal visible={!!reviewBooking} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Review {reviewBooking?.serviceName}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginVertical: 10 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} onPress={() => setReviewStars(n)} style={[styles.chip, reviewStars >= n && styles.chipActive]}>
                  <Text style={[styles.chipText, reviewStars >= n && styles.chipTextActive]}>{n} ★</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput value={reviewText} onChangeText={setReviewText} placeholder="Share your experience..." multiline style={[styles.input, { height: 80 }]} />
            <View style={styles.btnRow}>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => setReviewBooking(null)}>
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.solidBtn} onPress={handleSubmitReview}>
                <Text style={styles.solidBtnText}>Publish Review</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Complete Multi-Model Booking & Checkout Modal */}
      <BookingCheckoutModal
        service={checkoutService}
        addresses={addresses}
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
  root: { flex: 1, backgroundColor: COLORS.surfaceBg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 8 : 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    ...SHADOW.card,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandBadge: { width: 36, height: 36, borderRadius: 12, backgroundColor: COLORS.brandDark, alignItems: 'center', justifyContent: 'center' },
  brandBadgeText: { color: COLORS.brandPrimary, fontWeight: '900', fontSize: 13 },
  headerTitle: { fontSize: 16, fontWeight: '800', color: COLORS.brandDark },
  headerLoc: { fontSize: 11, color: COLORS.brandSecondary, fontWeight: '600' },
  backText: { fontSize: 14, fontWeight: '700', color: COLORS.brandDark },
  notifBtn: { backgroundColor: COLORS.mintLight, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: COLORS.mintBorder },
  notifBtnText: { fontSize: 11, fontWeight: '800', color: COLORS.brandDark },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  hero: { backgroundColor: COLORS.brandDark, borderRadius: 24, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(0,201,154,0.28)', ...SHADOW.floating },
  heroArt: { width: '100%', height: 146, borderRadius: 16, marginTop: 12, backgroundColor: '#12312B' },
  aboutArt: { width: 112, height: 112, borderRadius: 22, marginTop: 14, alignSelf: 'center', borderWidth: 2, borderColor: COLORS.brandPrimary },
  vibeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 8, marginRight: 8, ...SHADOW.card },
  vibeChipActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandPrimary },
  vibeEmoji: { fontSize: 16 },
  vibeLabel: { fontSize: 12, fontWeight: '700', color: COLORS.brandDark },
  vibeLabelActive: { color: COLORS.mintLight },
  heroLabel: { color: COLORS.mintLight, fontSize: 11, fontWeight: '700' },
  heroTitle: { color: COLORS.white, fontSize: 21, fontWeight: '800', marginTop: 4 },
  heroPillsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  heroPill: { fontSize: 10, fontWeight: '700', color: COLORS.mintLight, backgroundColor: 'rgba(0,201,154,0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, overflow: 'hidden' },
  searchBarFake: { backgroundColor: COLORS.white, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginTop: 14 },
  searchBarFakeText: { color: COLORS.textMuted, fontSize: 13 },
  promoBanner: { backgroundColor: COLORS.mintLight, borderRadius: 18, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: COLORS.mintBorder },
  promoTitle: { fontSize: 13, fontWeight: '800', color: COLORS.brandDark },
  promoSub: { fontSize: 11, color: COLORS.brandSecondary, marginTop: 3 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.brandDark, marginBottom: 10, marginTop: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 12, fontWeight: '700', color: COLORS.brandSecondary },
  catCard: { backgroundColor: COLORS.white, borderRadius: 18, padding: 14, marginRight: 10, width: 146, borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card },
  catIconBox: { width: 38, height: 38, borderRadius: 12, backgroundColor: COLORS.mintLight, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  catIconText: { fontSize: 18 },
  catTag: { fontSize: 10, fontWeight: '800', color: COLORS.brandDark, backgroundColor: COLORS.mintLight, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  catName: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginTop: 8 },
  modeGrid: { flexDirection: 'row', gap: 9, marginBottom: 16 },
  modeCard: { flex: 1, backgroundColor: COLORS.white, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'space-between', ...SHADOW.card },
  modeIcon: { fontSize: 18, marginBottom: 4 },
  modeCardActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  modeTitle: { fontSize: 11, fontWeight: '800', color: COLORS.brandDark },
  modeTitleActive: { color: COLORS.white },
  modeSub: { fontSize: 10, color: COLORS.textSecondary, marginTop: 4 },
  modeSubActive: { color: COLORS.mintLight },
  card: { backgroundColor: COLORS.white, borderRadius: 18, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.brandDark, alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintLight },
  avatarImgLg: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintLight },
  avatarText: { color: COLORS.brandPrimary, fontWeight: '800', fontSize: 14 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  subGreen: { fontSize: 12, fontWeight: '700', color: COLORS.brandSecondary, marginTop: 2 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  badge: { fontSize: 10, fontWeight: '800', color: COLORS.brandDark, backgroundColor: COLORS.mintLight, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  mono: { fontSize: 11, fontWeight: '800', color: COLORS.brandSecondary },
  price: { fontSize: 16, fontWeight: '800', color: COLORS.brandDark },
  input: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 13, color: COLORS.textPrimary },
  chip: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 7, marginRight: 6 },
  chipActive: { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.brandDark, fontWeight: '800' },
  miniPill: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  miniPillText: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  outlineBtn: { flex: 1, borderWidth: 1.5, borderColor: COLORS.mintBorder, backgroundColor: COLORS.white, borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  outlineBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  solidBtn: { flex: 1, backgroundColor: COLORS.brandPrimary, borderRadius: 14, paddingVertical: 12, alignItems: 'center', ...SHADOW.glow },
  solidBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  quoteBox: { backgroundColor: COLORS.amberBg, borderRadius: 14, padding: 12, marginTop: 8 },
  quoteTitle: { fontSize: 13, fontWeight: '800', color: COLORS.amberText },
  bottomBar: { flexDirection: 'row', backgroundColor: COLORS.white, borderTopWidth: 2, borderTopColor: COLORS.brandPrimary, borderLeftWidth: 1, borderRightWidth: 1, borderColor: COLORS.mintBorder, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 18 : 12, paddingHorizontal: 6, ...SHADOW.floating },
  bottomItem: { flex: 1, alignItems: 'center', gap: 4, borderRadius: 12, paddingVertical: 4 },
  bottomDot: { width: 20, height: 4, borderRadius: 99, backgroundColor: 'transparent' },
  bottomDotActive: { backgroundColor: COLORS.brandPrimary },
  bottomLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  bottomLabelActive: { color: COLORS.brandDark, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,31,27,0.55)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.mintBg, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 4, borderLeftWidth: 1.5, borderRightWidth: 1.5, borderTopColor: COLORS.brandPrimary, borderLeftColor: COLORS.mintBorder, borderRightColor: COLORS.mintBorder, padding: 20, maxHeight: '86%', ...SHADOW.floating },
  comparePill: { borderWidth: 1, borderColor: COLORS.mintBorder, backgroundColor: COLORS.mintLight, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 6 },
  comparePillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  comparePillText: { fontSize: 10, fontWeight: '800', color: COLORS.brandDark },
  comparePillTextActive: { color: COLORS.brandPrimary },
  compareBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.brandDark, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 2, borderTopColor: COLORS.brandPrimary },
  compareBarText: { color: COLORS.white, fontSize: 12, fontWeight: '800' },
  compareClearBtn: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 6 },
  compareClearText: { color: COLORS.mintLight, fontSize: 11, fontWeight: '700' },
  compareOpenBtn: { backgroundColor: COLORS.brandPrimary, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 6 },
  compareOpenText: { color: COLORS.brandDark, fontSize: 11, fontWeight: '800' },
});
