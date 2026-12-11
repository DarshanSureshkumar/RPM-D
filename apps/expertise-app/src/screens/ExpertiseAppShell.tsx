import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  StatusBar,
} from 'react-native';
import { COLORS, SHADOW } from '../theme';
import { apiRequest } from '../services/apiClient';
import { ExpertSession } from './ExpertiseAuth';
import { RpmLogo } from '../components/RpmLogo';

const EXPERT_HERO_IMG = require('../../assets/images/rpm-expert-dashboard.jpg');
const TRUST_IMG = require('../../assets/images/rpm-verified-trust.jpg');

type BottomTab = 'home' | 'services' | 'bookings' | 'earnings' | 'profile';
type SubScreen = null | 'availability' | 'reviews' | 'notifications' | 'support' | 'verification' | 'about';

interface ApiState {
  cities: { id: string; locality: string; pincode: string }[];
  categories: { id: string; name: string; commissionPct: number }[];
  providers: any[];
  services: any[];
  bookings: any[];
  payouts: any[];
  reviews: any[];
  tickets: any[];
  notifications: any[];
}

const BOOKING_MODELS = ['Scheduled Appointment', 'Instant Request', 'Quotation Request', 'Recurring Booking', 'Package Booking'];
const DELIVERY_MODES = ['Online', 'At Provider Location', 'At Customer Location'];
const PRICING_MODELS = ['Fixed', 'Hourly', 'Per-Session', 'Package', 'Custom Quotation'];

interface Props {
  session: ExpertSession;
  onLogout: () => void;
}

export function ExpertiseAppShell({ session, onLogout }: Props) {
  const [activeTab, setActiveTab] = useState<BottomTab>('home');
  const [subScreen, setSubScreen] = useState<SubScreen>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const screenFade = useRef(new Animated.Value(1)).current;
  const screenSlide = useRef(new Animated.Value(0)).current;
  const [animatedEarnings, setAnimatedEarnings] = useState(0);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    screenFade.setValue(0.2);
    screenSlide.setValue(10);
    Animated.parallel([
      Animated.timing(screenFade, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(screenSlide, { toValue: 0, duration: 240, useNativeDriver: true }),
    ]).start();
  }, [activeTab, subScreen, screenFade, screenSlide]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [state, setState] = useState<ApiState | null>(null);

  // Filters
  const [srvFilter, setSrvFilter] = useState('All');
  const [bkFilter, setBkFilter] = useState('All');
  const [earnTab, setEarnTab] = useState<'Overview' | 'Bookings' | 'Payouts'>('Overview');

  // Modals
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [newSrv, setNewSrv] = useState({
    name: '',
    description: '',
    category: 'Legal Services',
    expertiseArea: 'Property & Rental Agreements',
    pricingModel: 'Fixed',
    providerPrice: '2200',
    durationMins: '45',
    travelCharge: '150',
    bookingModels: ['Scheduled Appointment'],
    deliveryModes: ['Online'],
  });

  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [quoteTarget, setQuoteTarget] = useState<any | null>(null);
  const [quoteAmt, setQuoteAmt] = useState('3500');
  const [quoteBreakdown, setQuoteBreakdown] = useState('Document review + 60-min advisory session');
  const [quoteValid, setQuoteValid] = useState('13 Dec 2026');

  const [detailBk, setDetailBk] = useState<any | null>(null);

  // Availability form
  const [availDraft, setAvailDraft] = useState({
    workingDays: 'Mon–Sat',
    hours: '10:00 AM – 06:30 PM',
    slotMins: '45',
    bufferMins: '15',
    maxDailyBookings: '8',
    blockedDates: '15 Dec 2026',
    onlineEnabled: true,
    inPersonEnabled: true,
    temporarilyUnavailable: false,
  });

  // Support ticket & live About RPM info
  const [tktSubject, setTktSubject] = useState('');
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

  const fetchState = useCallback(async () => {
    try {
      setSyncError('');
      const [data, about] = await Promise.all([
        apiRequest<ApiState>('/api/v1/state'),
        apiRequest<typeof aboutInfo>('/api/v1/public/about').catch(() => null),
      ]);
      setState(data);
      if (about && about.companyName) {
        setAboutInfo((prev) => ({ ...prev, ...about }));
      }
      const me = data.providers.find((p) => p.id === session.providerId) || data.providers[0];
      if (me?.availability) {
        setAvailDraft({
          workingDays: me.availability.workingDays || 'Mon–Sat',
          hours: me.availability.hours || '10:00 AM – 06:30 PM',
          slotMins: String(me.availability.slotMins || 45),
          bufferMins: String(me.availability.bufferMins || 15),
          maxDailyBookings: String(me.availability.maxDailyBookings || 8),
          blockedDates: me.availability.blockedDates || 'None',
          onlineEnabled: !!me.availability.onlineEnabled,
          inPersonEnabled: !!me.availability.inPersonEnabled,
          temporarilyUnavailable: !!me.availability.temporarilyUnavailable,
        });
      }
    } catch (e: any) {
      setSyncError(`Sync offline (${e?.message || 'network error'}). Check shared API on :8080.`);
    } finally {
      setLoading(false);
    }
  }, [session.providerId]);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  const me = useMemo(() => {
    if (!state) return null;
    return state.providers.find((p) => p.id === session.providerId) || state.providers[0];
  }, [state, session.providerId]);

  const myServices = useMemo(() => {
    if (!state || !me) return [];
    const list = state.services.filter((s) => s.providerId === me.id);
    if (srvFilter === 'All') return list;
    if (srvFilter === 'Active') return list.filter((s) => s.published);
    if (srvFilter === 'Pending') return list.filter((s) => s.approvalStatus === 'Pending');
    if (srvFilter === 'Draft') return list.filter((s) => s.approvalStatus === 'Draft');
    return list.filter((s) => s.approvalStatus === 'Rejected' || !s.published);
  }, [state, me, srvFilter]);

  const myBookings = useMemo(() => {
    if (!state || !me) return [];
    const list = state.bookings.filter((b) => b.providerId === me.id);
    if (bkFilter === 'All') return list;
    if (bkFilter === 'Quotations') return list.filter((b) => b.bookingModel === 'Quotation Request');
    if (bkFilter === 'New Requests') return list.filter((b) => ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus));
    if (bkFilter === 'Today') return list.filter((b) => b.isToday);
    return list.filter((b) => b.bookingStatus === bkFilter);
  }, [state, me, bkFilter]);

  const myPayouts = useMemo(() => (state && me ? state.payouts.filter((p) => p.providerId === me.id) : []), [state, me]);
  const myReviews = useMemo(() => (state && me ? state.reviews.filter((r) => r.providerId === me.id) : []), [state, me]);
  const unreadNotifs = (state?.notifications || []).filter((n) => !n.read).length;

  useEffect(() => {
    const target = Number(me?.totalEarnings || 0);
    if (activeTab !== 'earnings' || target <= 0) {
      setAnimatedEarnings(target);
      return;
    }
    let frame = 0;
    const totalFrames = 22;
    const id = setInterval(() => {
      frame += 1;
      const eased = 1 - Math.pow(1 - Math.min(frame / totalFrames, 1), 3);
      setAnimatedEarnings(Math.round(target * eased));
      if (frame >= totalFrames) clearInterval(id);
    }, 22);
    return () => clearInterval(id);
  }, [activeTab, me?.totalEarnings]);

  const toggleArr = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const handleCreateService = async (isDraft: boolean) => {
    if (!newSrv.name.trim() || !me) {
      Alert.alert('Validation', 'Please enter a service name.');
      return;
    }
    try {
      await apiRequest('/api/v1/services', {
        method: 'POST',
        body: JSON.stringify({
          ...newSrv,
          providerId: me.id,
          providerName: me.name,
          locations: me.serviceableLocalities,
          isDraft,
        }),
      });
      setAddServiceOpen(false);
      setNewSrv({ ...newSrv, name: '', description: '' });
      await fetchState();
      Alert.alert(
        isDraft ? 'Saved as Draft' : 'Submitted for Admin Approval',
        'Synced live with the shared backend & Admin Panel.'
      );
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const handleBookingUpdate = async (bkId: string, patch: Record<string, any>) => {
    try {
      await apiRequest(`/api/v1/bookings/${bkId}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...patch, actor: me?.name, role: 'Expert' }),
      });
      await fetchState();
      Alert.alert('Updated & Synced', 'Status updated across Expertise App, Customer App & Admin Panel.');
    } catch (e: any) {
      Alert.alert('Update Failed', e.message);
    }
  };

  const handleSaveAvailability = async () => {
    if (!me) return;
    try {
      await apiRequest(`/api/v1/providers/${me.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({
          workingDays: availDraft.workingDays,
          hours: availDraft.hours,
          slotMins: Number(availDraft.slotMins) || 45,
          bufferMins: Number(availDraft.bufferMins) || 15,
          maxDailyBookings: Number(availDraft.maxDailyBookings) || 8,
          blockedDates: availDraft.blockedDates,
          onlineEnabled: availDraft.onlineEnabled,
          inPersonEnabled: availDraft.inPersonEnabled,
          temporarilyUnavailable: availDraft.temporarilyUnavailable,
        }),
      });
      await fetchState();
      Alert.alert('Availability Synced', 'Customer-facing booking availability updated live.');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const handleRaiseTicket = async () => {
    if (!tktSubject.trim() || !me) return;
    try {
      await apiRequest('/api/v1/tickets', {
        method: 'POST',
        body: JSON.stringify({ requester: me.name, category: 'Expert Support', subject: tktSubject.trim() }),
      });
      setTktSubject('');
      await fetchState();
      Alert.alert('Ticket Submitted', 'Synced with Admin Support Centre.');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brandPrimary} />
        <Text style={styles.meta}>Syncing with shared RPM DScheduling API...</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          {subScreen ? (
            <TouchableOpacity onPress={() => setSubScreen(null)}>
              <Text style={styles.backText}>← Back</Text>
            </TouchableOpacity>
          ) : (
            <>
              <RpmLogo variant="light" compact size="sm" />
              <View>
                <Text style={styles.headerTitle}>RPM Expertise</Text>
                <Text style={styles.headerSub}>
                  {me?.verificationStatus} • {syncError ? 'Offline' : 'Live Synced'}
                </Text>
              </View>
            </>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TouchableOpacity onPress={fetchState} style={styles.iconPill}>
            <Text style={styles.iconPillText}>↻ Sync</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSubScreen('notifications')} style={styles.iconPill}>
            <Text style={styles.iconPillText}>Alerts ({unreadNotifs})</Text>
          </TouchableOpacity>
        </View>
      </View>

      {syncError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{syncError}</Text>
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
      >
        <Animated.View style={{ opacity: screenFade, transform: [{ translateY: screenSlide }] }}>
        {/* SUB-SCREENS */}
        {subScreen === 'availability' && (
          <>
            <Text style={styles.sectionTitle}>Availability Management</Text>
            <View style={styles.card}>
              <Text style={styles.label}>Working Days</Text>
              <TextInput style={styles.input} value={availDraft.workingDays} onChangeText={(v) => setAvailDraft({ ...availDraft, workingDays: v })} />
              <Text style={styles.label}>Working Hours</Text>
              <TextInput style={styles.input} value={availDraft.hours} onChangeText={(v) => setAvailDraft({ ...availDraft, hours: v })} />
              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Slot (mins)</Text>
                  <TextInput style={styles.input} keyboardType="numeric" value={availDraft.slotMins} onChangeText={(v) => setAvailDraft({ ...availDraft, slotMins: v })} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Buffer (mins)</Text>
                  <TextInput style={styles.input} keyboardType="numeric" value={availDraft.bufferMins} onChangeText={(v) => setAvailDraft({ ...availDraft, bufferMins: v })} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Max/Day</Text>
                  <TextInput style={styles.input} keyboardType="numeric" value={availDraft.maxDailyBookings} onChangeText={(v) => setAvailDraft({ ...availDraft, maxDailyBookings: v })} />
                </View>
              </View>
              <Text style={styles.label}>Blocked Dates / Holidays</Text>
              <TextInput style={styles.input} value={availDraft.blockedDates} onChangeText={(v) => setAvailDraft({ ...availDraft, blockedDates: v })} />
              <View style={[styles.rowBetween, { marginTop: 12 }]}>
                <Text style={styles.cardTitle}>Online Delivery Enabled</Text>
                <Switch value={availDraft.onlineEnabled} onValueChange={(v) => setAvailDraft({ ...availDraft, onlineEnabled: v })} />
              </View>
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <Text style={styles.cardTitle}>In-Person Delivery Enabled</Text>
                <Switch value={availDraft.inPersonEnabled} onValueChange={(v) => setAvailDraft({ ...availDraft, inPersonEnabled: v })} />
              </View>
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <Text style={styles.cardTitle}>Temporarily Unavailable (Leave)</Text>
                <Switch value={availDraft.temporarilyUnavailable} onValueChange={(v) => setAvailDraft({ ...availDraft, temporarilyUnavailable: v })} />
              </View>
              <TouchableOpacity style={styles.solidBtn} onPress={handleSaveAvailability}>
                <Text style={styles.solidBtnText}>Save & Sync Availability</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {subScreen === 'reviews' && (
          <>
            <Text style={styles.sectionTitle}>Ratings & Reviews (★ {me?.rating || 4.9})</Text>
            {myReviews.map((r) => (
              <View key={r.id} style={styles.card}>
                <Text style={styles.cardTitle}>{r.customerName} • ★ {r.rating}</Text>
                <Text style={styles.meta}>Booking: {r.bookingId} • {r.date}</Text>
                <Text style={[styles.meta, { marginTop: 4 }]}>{r.comment}</Text>
              </View>
            ))}
          </>
        )}

        {subScreen === 'notifications' && (
          <>
            <Text style={styles.sectionTitle}>Notifications</Text>
            {(state?.notifications || []).map((n) => (
              <View key={n.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{n.title}</Text>
                  <Text style={styles.meta}>{n.time}</Text>
                </View>
                <Text style={styles.meta}>{n.message}</Text>
              </View>
            ))}
          </>
        )}

        {subScreen === 'support' && (
          <>
            <Text style={styles.sectionTitle}>Help & Support</Text>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Create Support Ticket</Text>
              <TextInput value={tktSubject} onChangeText={setTktSubject} placeholder="Describe payout, booking, or verification issue..." style={[styles.input, { marginTop: 8 }]} />
              <TouchableOpacity style={styles.solidBtn} onPress={handleRaiseTicket}>
                <Text style={styles.solidBtnText}>Submit Ticket</Text>
              </TouchableOpacity>
            </View>
            {(state?.tickets || []).map((t) => (
              <View key={t.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mono}>{t.ticketId}</Text>
                  <Text style={styles.badge}>{t.status}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 4 }]}>{t.subject}</Text>
                <Text style={styles.meta}>{t.reply}</Text>
              </View>
            ))}
          </>
        )}

        {subScreen === 'verification' && me && (
          <>
            <Text style={styles.sectionTitle}>Verification & Documents</Text>
            <View style={styles.card}>
              <Text style={styles.badge}>Verification: {me.verificationStatus}</Text>
              <Text style={[styles.cardTitle, { marginTop: 8 }]}>{me.name}</Text>
              <Text style={styles.meta}>{me.qualifications}</Text>
              <Text style={styles.meta}>Submitted Docs (Private): {(me.documentsSubmitted || []).join(', ')}</Text>
              <Text style={styles.meta}>Account Status: {me.accountStatus}</Text>
            </View>
          </>
        )}

        {/* TAB 1: HOME */}
        {!subScreen && activeTab === 'home' && me && (
          <>
            {me.verificationStatus !== 'Approved' && (
              <View style={styles.warnBox}>
                <Text style={styles.warnTitle}>Verification Status: {me.verificationStatus}</Text>
                <Text style={styles.warnText}>
                  Your services will only become discoverable in the Customer App once approved by Admin.
                </Text>
              </View>
            )}

            <View style={styles.hero}>
              <Text style={styles.heroSub}>✨ {me.category} • 📍 {me.city}</Text>
              <Text style={styles.heroTitle}>Welcome, {me.name} 👋</Text>
              <Image source={EXPERT_HERO_IMG} style={styles.heroArt} resizeMode="cover" />
              <Text style={[styles.heroSub, { marginTop: 10 }]}>🎯 Profile Completion: 95% • ⭐ {me.rating} ({me.reviewsCount} reviews)</Text>
            </View>

            <View style={styles.kpiGrid}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>📅 {myBookings.filter((b) => b.isToday).length}</Text>
                <Text style={styles.kpiLbl}>Today&apos;s Bookings</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>🔔 {myBookings.filter((b) => ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus)).length}</Text>
                <Text style={styles.kpiLbl}>New Requests</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>💰 ₹{(me.totalEarnings || 0).toLocaleString('en-IN')}</Text>
                <Text style={styles.kpiLbl}>Net Earnings</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>⏳ ₹{(me.pendingPayout || 0).toLocaleString('en-IN')}</Text>
                <Text style={styles.kpiLbl}>Pending Payout</Text>
              </View>
            </View>

            {/* Quick Actions */}
            <Text style={styles.sectionTitle}>⚡ Quick Actions</Text>
            <View style={styles.quickGrid}>
              <TouchableOpacity style={styles.quickBtn} onPress={() => setAddServiceOpen(true)}>
                <Text style={styles.quickBtnText}>➕ Add Service</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickBtn} onPress={() => setSubScreen('availability')}>
                <Text style={styles.quickBtnText}>🗓️ Availability</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickBtn} onPress={() => setActiveTab('bookings')}>
                <Text style={styles.quickBtnText}>📋 View Bookings</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickBtn} onPress={() => setActiveTab('profile')}>
                <Text style={styles.quickBtnText}>👤 Update Profile</Text>
              </TouchableOpacity>
            </View>

            {/* Pending Requests Preview */}
            <Text style={styles.sectionTitle}>Actionable Requests & Quotations</Text>
            {myBookings.slice(0, 3).map((b) => (
              <View key={b.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mono}>{b.bookingId}</Text>
                  <Text style={styles.badge}>{b.bookingStatus}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 4 }]}>{b.serviceName}</Text>
                <Text style={styles.meta}>{b.customerName} ({b.customerLocality}) • {b.bookingModel} • {b.deliveryMode}</Text>
                <Text style={styles.meta}>{b.date} • {b.time} • Pay: {b.paymentStatus}</Text>
              </View>
            ))}
          </>
        )}

        {/* TAB 2: SERVICES */}
        {!subScreen && activeTab === 'services' && (
          <>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>My Services</Text>
              <TouchableOpacity style={styles.smallSolidBtn} onPress={() => setAddServiceOpen(true)}>
                <Text style={styles.solidBtnText}>+ Add Service</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {['All', 'Active', 'Pending', 'Draft', 'Inactive'].map((f) => (
                <TouchableOpacity key={f} onPress={() => setSrvFilter(f)} style={[styles.chip, srvFilter === f && styles.chipActive]}>
                  <Text style={[styles.chipText, srvFilter === f && styles.chipTextActive]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {myServices.map((s) => (
              <View key={s.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mono}>{s.code}</Text>
                  <Text style={styles.badge}>{s.approvalStatus}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 4 }]}>{s.name}</Text>
                <Text style={styles.meta}>{s.category} • {s.pricingModel} • Provider ₹{s.providerPrice} (Customer ₹{s.customerPrice})</Text>
                <Text style={styles.meta}>Models: {(s.bookingModels || []).join(', ')}</Text>
                <Text style={styles.meta}>Delivery: {(s.deliveryModes || []).join(', ')}</Text>
                {s.correctionNote ? <Text style={{ fontSize: 11, color: COLORS.redText, marginTop: 4 }}>Admin Note: {s.correctionNote}</Text> : null}
              </View>
            ))}
          </>
        )}

        {/* TAB 3: BOOKINGS & QUOTATIONS & SESSIONS */}
        {!subScreen && activeTab === 'bookings' && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {['All', 'New Requests', 'Quotations', 'Today', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'].map((f) => (
                <TouchableOpacity key={f} onPress={() => setBkFilter(f)} style={[styles.chip, bkFilter === f && styles.chipActive]}>
                  <Text style={[styles.chipText, bkFilter === f && styles.chipTextActive]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {myBookings.map((b) => (
              <View key={b.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mono}>{b.bookingId}</Text>
                  <Text style={styles.badge}>{b.bookingStatus}</Text>
                </View>
                <Text style={[styles.cardTitle, { marginTop: 4 }]}>{b.serviceName}</Text>
                <Text style={styles.meta}>Customer: {b.customerName} ({b.customerLocality})</Text>
                <Text style={styles.meta}>{b.bookingModel} • {b.deliveryMode} • {b.date} {b.time}</Text>
                <Text style={styles.meta}>Pay: {b.paymentStatus} • Gross ₹{b.totalAmount} (Your Net ₹{b.expertNet})</Text>
                {b.instructions ? <Text style={[styles.meta, { fontStyle: 'italic' }]}>"{b.instructions}"</Text> : null}

                {/* Quotation Actions */}
                {b.bookingModel === 'Quotation Request' && b.quotationStatus === 'New Request' && (
                  <TouchableOpacity
                    style={[styles.solidBtn, { marginTop: 10 }]}
                    onPress={() => {
                      setQuoteTarget(b);
                      setQuoteAmt('3400');
                    }}
                  >
                    <Text style={styles.solidBtnText}>Submit Quotation</Text>
                  </TouchableOpacity>
                )}

                {/* Pending Acceptance Actions */}
                {b.bookingStatus === 'Awaiting Provider Response' && (
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      style={[styles.outlineBtn, { borderColor: COLORS.redText }]}
                      onPress={() => { setRejectTarget(b); setRejectReason(''); }}
                    >
                      <Text style={[styles.outlineBtnText, { color: COLORS.redText }]}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.solidBtn}
                      onPress={() => handleBookingUpdate(b.id, { bookingStatus: 'Confirmed', reason: 'Accepted by expert' })}
                    >
                      <Text style={styles.solidBtnText}>Accept & Confirm</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Session Delivery Actions */}
                {b.bookingStatus === 'Confirmed' && (
                  <View style={styles.btnRow}>
                    <TouchableOpacity style={styles.outlineBtn} onPress={() => setDetailBk(b)}>
                      <Text style={styles.outlineBtnText}>Details</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.solidBtn}
                      onPress={() => handleBookingUpdate(b.id, { bookingStatus: 'In Progress', reason: 'Session started by expert' })}
                    >
                      <Text style={styles.solidBtnText}>
                        {b.deliveryMode === 'Online' ? 'Join & Start Online' : 'Start Session'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {b.bookingStatus === 'In Progress' && (
                  <TouchableOpacity
                    style={[styles.solidBtn, { marginTop: 10 }]}
                    onPress={() => handleBookingUpdate(b.id, { bookingStatus: 'Completed', reason: 'Session completed by expert' })}
                  >
                    <Text style={styles.solidBtnText}>Complete Service / Session</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </>
        )}

        {/* TAB 4: EARNINGS */}
        {!subScreen && activeTab === 'earnings' && me && (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroSub}>NET EXPERT EARNINGS (BACKEND CALCULATED)</Text>
              <Text style={styles.heroTitle}>₹{(animatedEarnings || me.totalEarnings || 0).toLocaleString('en-IN')}</Text>
              <Text style={styles.heroSub}>Pending Payout: ₹{(me.pendingPayout || 0).toLocaleString('en-IN')} • {me.bankAccountMasked}</Text>
            </View>

            <View style={[styles.rowGap, { marginBottom: 12 }]}>
              {(['Overview', 'Bookings', 'Payouts'] as const).map((t) => (
                <TouchableOpacity key={t} onPress={() => setEarnTab(t)} style={[styles.chip, earnTab === t && styles.chipActive]}>
                  <Text style={[styles.chipText, earnTab === t && styles.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {earnTab === 'Overview' && (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Weekly Earnings Trend (₹)</Text>
                  <Text style={styles.meta}>Completed & confirmed net earnings across recent days</Text>
                  <View style={styles.chartRow}>
                    {[
                      { day: 'Mon', pct: 48, amt: '4.2k' },
                      { day: 'Tue', pct: 68, amt: '6.1k' },
                      { day: 'Wed', pct: 40, amt: '3.5k' },
                      { day: 'Thu', pct: 86, amt: '7.8k' },
                      { day: 'Fri', pct: 100, amt: '8.9k' },
                      { day: 'Sat', pct: 62, amt: '5.4k' },
                    ].map((bar) => (
                      <View key={bar.day} style={styles.chartCol}>
                        <Text style={styles.chartAmt}>{bar.amt}</Text>
                        <View style={styles.chartTrack}>
                          <View
                            style={[
                              styles.chartFill,
                              {
                                height: `${bar.pct}%`,
                                backgroundColor: bar.pct >= 80 ? COLORS.brandPrimary : COLORS.brandDark,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.chartDay}>{bar.day}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Transparent Commission & Payout Split</Text>
                  <Text style={styles.meta}>• Customer payments, platform commission, and net expert earnings are maintained separately in the backend.</Text>
                  <Text style={styles.meta}>• Payout Account: {me.bankAccountMasked} (Private — never exposed to customers)</Text>
                </View>
              </>
            )}

            {earnTab === 'Bookings' &&
              myBookings.map((b) => (
                <View key={b.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.mono}>{b.bookingId}</Text>
                    <Text style={styles.badge}>{b.paymentStatus}</Text>
                  </View>
                  <Text style={[styles.cardTitle, { marginTop: 4 }]}>{b.serviceName}</Text>
                  <Text style={styles.meta}>Gross ₹{b.totalAmount} − Commission ₹{b.commissionAmount} = Net ₹{b.expertNet}</Text>
                </View>
              ))}

            {earnTab === 'Payouts' &&
              myPayouts.map((p) => (
                <View key={p.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.mono}>{p.payoutId}</Text>
                    <Text style={styles.badge}>{p.status}</Text>
                  </View>
                  <Text style={[styles.cardTitle, { marginTop: 4 }]}>Net Payable: ₹{p.netPayable.toLocaleString('en-IN')}</Text>
                  <Text style={styles.meta}>{p.period} • Gross ₹{p.gross} − Comm ₹{p.commission}</Text>
                </View>
              ))}
          </>
        )}

        {/* SUBSCREEN: ABOUT RPM & CONTACT US */}
        {subScreen === 'about' && (
          <>
            <View style={styles.hero}>
              <RpmLogo variant="dark" size="md" subtitle="EXPERTISE PORTAL" />
              <Image source={TRUST_IMG} style={styles.aboutArt} resizeMode="cover" />
              <Text style={[styles.heroTitle, { marginTop: 12 }]}>About RPM</Text>
              <Text style={[styles.heroSub, { marginTop: 6, lineHeight: 18 }]}>{aboutInfo.heroSummary}</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Who We Are</Text>
              <Text style={[styles.meta, { lineHeight: 19 }]}>{aboutInfo.description}</Text>
              <View style={{ marginTop: 10, gap: 5 }}>
                {(aboutInfo.highlights || []).map((h) => (
                  <Text key={h} style={{ fontSize: 12, fontWeight: '700', color: COLORS.brandSecondary }}>✓ {h}</Text>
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
              <Text style={styles.meta}>RPM Expertise App • v1.0.0</Text>
              <Text style={[styles.meta, { marginTop: 2 }]}>© 2026 RPM Services Marketplace. All rights reserved.</Text>
            </View>
          </>
        )}

        {/* TAB 5: PROFILE */}
        {!subScreen && activeTab === 'profile' && me && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{me.name}</Text>
              <Text style={styles.meta}>{me.title} • {me.category}</Text>
              <Text style={styles.meta}>{me.qualifications}</Text>
              <Text style={styles.meta}>Localities: {(me.serviceableLocalities || []).join(', ')}</Text>
            </View>
            {[
              { label: 'Availability & Blocked Dates', target: 'availability' as SubScreen },
              { label: 'Verification Status & Documents', target: 'verification' as SubScreen },
              { label: 'Ratings & Customer Reviews', target: 'reviews' as SubScreen },
              { label: 'Notifications', target: 'notifications' as SubScreen },
              { label: 'Help & Support', target: 'support' as SubScreen },
              { label: 'About RPM & Contact Us', target: 'about' as SubScreen },
            ].map((row) => (
              <TouchableOpacity key={row.label} style={styles.card} onPress={() => setSubScreen(row.target)}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{row.label}</Text>
                  <Text style={styles.link}>Open →</Text>
                </View>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={[styles.outlineBtn, { borderColor: COLORS.redText, marginTop: 10 }]} onPress={onLogout}>
              <Text style={[styles.outlineBtnText, { color: COLORS.redText }]}>Logout</Text>
            </TouchableOpacity>
          </>
        )}
        </Animated.View>
      </ScrollView>

      {/* FIVE BOTTOM TABS: Home | Services | Bookings | Earnings | Profile */}
      <View style={styles.bottomBar}>
        {(
          [
            { key: 'home', label: 'Home', icon: '🏠' },
            { key: 'services', label: 'Services', icon: '🛠️' },
            { key: 'bookings', label: 'Bookings', icon: '📅' },
            { key: 'earnings', label: 'Earnings', icon: '💰' },
            { key: 'profile', label: 'Profile', icon: '👤' },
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

      {/* Add Service Modal */}
      <Modal visible={addServiceOpen} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sectionTitle}>Add New Service Offering</Text>
              <Text style={styles.label}>Service Name</Text>
              <TextInput style={styles.input} value={newSrv.name} onChangeText={(v) => setNewSrv({ ...newSrv, name: v })} placeholder="e.g., Commercial Lease Drafting" />
              <Text style={styles.label}>Description</Text>
              <TextInput style={styles.input} value={newSrv.description} onChangeText={(v) => setNewSrv({ ...newSrv, description: v })} placeholder="Scope & deliverables..." />
              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Your Price (₹)</Text>
                  <TextInput style={styles.input} keyboardType="numeric" value={newSrv.providerPrice} onChangeText={(v) => setNewSrv({ ...newSrv, providerPrice: v })} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Duration (m)</Text>
                  <TextInput style={styles.input} keyboardType="numeric" value={newSrv.durationMins} onChangeText={(v) => setNewSrv({ ...newSrv, durationMins: v })} />
                </View>
              </View>
              <Text style={styles.label}>Pricing Model</Text>
              <View style={styles.wrap}>
                {PRICING_MODELS.map((pm) => (
                  <TouchableOpacity key={pm} onPress={() => setNewSrv({ ...newSrv, pricingModel: pm })} style={[styles.chip, newSrv.pricingModel === pm && styles.chipActive]}>
                    <Text style={[styles.chipText, newSrv.pricingModel === pm && styles.chipTextActive]}>{pm}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Booking Models</Text>
              <View style={styles.wrap}>
                {BOOKING_MODELS.map((bm) => (
                  <TouchableOpacity key={bm} onPress={() => setNewSrv({ ...newSrv, bookingModels: toggleArr(newSrv.bookingModels, bm) })} style={[styles.chip, newSrv.bookingModels.includes(bm) && styles.chipActive]}>
                    <Text style={[styles.chipText, newSrv.bookingModels.includes(bm) && styles.chipTextActive]}>{bm}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Delivery Modes</Text>
              <View style={styles.wrap}>
                {DELIVERY_MODES.map((dm) => (
                  <TouchableOpacity key={dm} onPress={() => setNewSrv({ ...newSrv, deliveryModes: toggleArr(newSrv.deliveryModes, dm) })} style={[styles.chip, newSrv.deliveryModes.includes(dm) && styles.chipActive]}>
                    <Text style={[styles.chipText, newSrv.deliveryModes.includes(dm) && styles.chipTextActive]}>{dm}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.btnRow}>
                <TouchableOpacity style={styles.outlineBtn} onPress={() => handleCreateService(true)}>
                  <Text style={styles.outlineBtnText}>Save Draft</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.solidBtn} onPress={() => handleCreateService(false)}>
                  <Text style={styles.solidBtnText}>Submit for Approval</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={() => setAddServiceOpen(false)} style={{ marginTop: 10 }}>
                <Text style={{ textAlign: 'center', color: COLORS.textMuted, fontSize: 12 }}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Reject Booking Modal */}
      <Modal visible={!!rejectTarget} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Reject Booking {rejectTarget?.bookingId}</Text>
            <TextInput value={rejectReason} onChangeText={setRejectReason} placeholder="Mandatory rejection reason..." style={[styles.input, { marginTop: 10 }]} />
            <View style={styles.btnRow}>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => setRejectTarget(null)}>
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.solidBtn, { backgroundColor: COLORS.redText }]}
                onPress={() => {
                  if (!rejectReason.trim() || !rejectTarget) return;
                  handleBookingUpdate(rejectTarget.id, { bookingStatus: 'Rejected', reason: rejectReason.trim() });
                  setRejectTarget(null);
                }}
              >
                <Text style={styles.solidBtnText}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Submit Quotation Modal */}
      <Modal visible={!!quoteTarget} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Submit Quotation for {quoteTarget?.bookingId}</Text>
            <Text style={styles.meta}>Requirement: {quoteTarget?.instructions}</Text>
            <Text style={styles.label}>Quoted Amount (₹)</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={quoteAmt} onChangeText={setQuoteAmt} />
            <Text style={styles.label}>Cost Breakdown & Conditions</Text>
            <TextInput style={styles.input} value={quoteBreakdown} onChangeText={setQuoteBreakdown} />
            <Text style={styles.label}>Valid Until</Text>
            <TextInput style={styles.input} value={quoteValid} onChangeText={setQuoteValid} />
            <View style={styles.btnRow}>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => setQuoteTarget(null)}>
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.solidBtn}
                onPress={() => {
                  if (!quoteTarget) return;
                  handleBookingUpdate(quoteTarget.id, {
                    quotationStatus: 'Quote Received',
                    quotedAmount: Number(quoteAmt) || 3000,
                    quoteBreakdown,
                    quoteValidUntil: quoteValid,
                    reason: `Submitted quotation ₹${quoteAmt}`,
                  });
                  setQuoteTarget(null);
                }}
              >
                <Text style={styles.solidBtnText}>Send Quote to Customer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Booking Details Modal */}
      <Modal visible={!!detailBk} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.mono}>{detailBk?.bookingId}</Text>
            <Text style={[styles.cardTitle, { marginTop: 4 }]}>{detailBk?.serviceName}</Text>
            <Text style={styles.meta}>Customer: {detailBk?.customerName} ({detailBk?.customerLocality})</Text>
            <Text style={styles.meta}>Location/Link: {detailBk?.locationOrMeeting}</Text>
            <Text style={styles.meta}>Instructions: {detailBk?.instructions}</Text>
            <TouchableOpacity style={[styles.solidBtn, { marginTop: 14 }]} onPress={() => setDetailBk(null)}>
              <Text style={styles.solidBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.surfaceBg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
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
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandBadge: { width: 36, height: 36, borderRadius: 12, backgroundColor: COLORS.brandDark, alignItems: 'center', justifyContent: 'center' },
  brandBadgeText: { color: COLORS.brandPrimary, fontWeight: '900', fontSize: 13 },
  headerTitle: { fontSize: 16, fontWeight: '800', color: COLORS.brandDark },
  headerSub: { fontSize: 11, color: COLORS.brandSecondary, fontWeight: '600' },
  backText: { fontSize: 14, fontWeight: '700', color: COLORS.brandDark },
  iconPill: { backgroundColor: COLORS.mintLight, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: COLORS.mintBorder },
  iconPillText: { fontSize: 11, fontWeight: '800', color: COLORS.brandDark },
  errorBanner: { backgroundColor: COLORS.redBg, paddingHorizontal: 14, paddingVertical: 8 },
  errorText: { fontSize: 11, color: COLORS.redText, fontWeight: '600' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  warnBox: { backgroundColor: COLORS.amberBg, borderRadius: 18, padding: 14, marginBottom: 14 },
  warnTitle: { fontSize: 13, fontWeight: '800', color: COLORS.amberText },
  warnText: { fontSize: 12, color: COLORS.amberText, marginTop: 2 },
  hero: { backgroundColor: COLORS.brandDark, borderRadius: 24, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(0,201,154,0.28)', ...SHADOW.floating },
  heroArt: { width: '100%', height: 142, borderRadius: 16, marginTop: 12, backgroundColor: '#12312B' },
  aboutArt: { width: 112, height: 112, borderRadius: 22, marginTop: 14, alignSelf: 'center', borderWidth: 2, borderColor: COLORS.brandPrimary },
  heroTitle: { color: COLORS.white, fontSize: 21, fontWeight: '800', marginTop: 4 },
  heroSub: { color: COLORS.mintLight, fontSize: 11, fontWeight: '700', marginTop: 3 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  kpiBox: { width: '48%', backgroundColor: COLORS.white, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card },
  kpiVal: { fontSize: 20, fontWeight: '800', color: COLORS.brandDark },
  kpiLbl: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  quickBtn: { width: '48%', backgroundColor: COLORS.mintLight, borderRadius: 16, padding: 13, borderWidth: 1, borderColor: COLORS.mintBorder, alignItems: 'center' },
  quickBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.brandDark, marginBottom: 10, marginTop: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', gap: 8 },
  card: { backgroundColor: COLORS.white, borderRadius: 18, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  mono: { fontSize: 11, fontWeight: '800', color: COLORS.brandSecondary },
  badge: { fontSize: 10, fontWeight: '800', color: COLORS.brandDark, backgroundColor: COLORS.mintLight, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  link: { fontSize: 12, fontWeight: '700', color: COLORS.brandSecondary },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: COLORS.surfaceBg, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 13, color: COLORS.textPrimary },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7, marginRight: 4 },
  chipActive: { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary },
  chipText: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.brandDark, fontWeight: '800' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  outlineBtn: { flex: 1, borderWidth: 1.5, borderColor: COLORS.mintBorder, backgroundColor: COLORS.white, borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  outlineBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  solidBtn: { flex: 1, backgroundColor: COLORS.brandPrimary, borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 8, ...SHADOW.glow },
  smallSolidBtn: { backgroundColor: COLORS.brandPrimary, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 8 },
  solidBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  bottomBar: { flexDirection: 'row', backgroundColor: COLORS.white, borderTopWidth: 2, borderTopColor: COLORS.brandPrimary, borderLeftWidth: 1, borderRightWidth: 1, borderColor: COLORS.mintBorder, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 18 : 12, paddingHorizontal: 6, ...SHADOW.floating },
  bottomItem: { flex: 1, alignItems: 'center', gap: 4, borderRadius: 12, paddingVertical: 4 },
  bottomDot: { width: 20, height: 4, borderRadius: 99, backgroundColor: 'transparent' },
  bottomDotActive: { backgroundColor: COLORS.brandPrimary },
  bottomLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  bottomLabelActive: { color: COLORS.brandDark, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,31,27,0.55)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.mintBg, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 4, borderLeftWidth: 1.5, borderRightWidth: 1.5, borderTopColor: COLORS.brandPrimary, borderLeftColor: COLORS.mintBorder, borderRightColor: COLORS.mintBorder, padding: 20, maxHeight: '88%', ...SHADOW.floating },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 132, marginTop: 14, paddingTop: 10 },
  chartCol: { flex: 1, alignItems: 'center', gap: 5 },
  chartTrack: { width: 22, height: 84, borderRadius: 99, backgroundColor: COLORS.mintLight, justifyContent: 'flex-end', overflow: 'hidden' },
  chartFill: { width: '100%', borderRadius: 99 },
  chartAmt: { fontSize: 9, fontWeight: '700', color: COLORS.textSecondary },
  chartDay: { fontSize: 10, fontWeight: '700', color: COLORS.brandDark },
});
