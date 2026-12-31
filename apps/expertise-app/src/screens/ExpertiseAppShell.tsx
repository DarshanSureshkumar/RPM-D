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
  BackHandler,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Globe,
  GraduationCap,
  Hand,
  Home,
  Hourglass,
  Image as ImageIcon,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Target,
  Trash2,
  Upload,
  User,
  Video,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react-native';
import { COLORS, SHADOW } from '../theme';
import { apiRequest, getExpertJwt, loginExpertJwt, setExpertJwt } from '../services/apiClient';
import { ExpertSession } from './ExpertiseAuth';
import { RpmLogo } from '../components/RpmLogo';
import { SlideToAccept } from '../components/SlideToAccept';
import { AmbientBackdrop } from '../components/AmbientBackdrop';

const EXPERT_HERO_IMG = require('../../assets/images/rpm-expert-dashboard.jpg');
const TRUST_IMG = require('../../assets/images/rpm-verified-trust.jpg');

function getBookingStatusMeta(status: string) {
  switch (status) {
    case 'Confirmed':
      return { label: 'Confirmed', bg: '#ECFDF5', text: '#047857', dot: '#10B981', accent: '#10B981' };
    case 'Awaiting Provider Response':
      return { label: 'Pending Reply', bg: '#FEF3C7', text: '#B45309', dot: '#F59E0B', accent: '#F59E0B' };
    case 'Requested':
      return { label: 'Pending Action', bg: '#EFF6FF', text: '#1D4ED8', dot: '#3B82F6', accent: '#3B82F6' };
    case 'In Progress':
      return { label: 'In Progress', bg: '#F0FDFA', text: '#0F766E', dot: '#14B8A6', accent: '#14B8A6' };
    case 'Completed':
      return { label: 'Completed', bg: '#F1F5F9', text: '#334155', dot: '#64748B', accent: '#64748B' };
    case 'Cancelled':
    case 'Rejected':
      return { label: status, bg: '#FEF2F2', text: '#B91C1C', dot: '#EF4444', accent: '#EF4444' };
    default:
      return { label: status, bg: '#F1F5F9', text: '#334155', dot: '#64748B', accent: '#94A3B8' };
  }
}

function getPaymentMeta(status: string) {
  if (status === 'Collected' || status === 'Paid') {
    return { label: 'Paid', bg: '#ECFDF5', text: '#047857' };
  }
  if (status === 'Refunded' || status === 'Partially Refunded') {
    return { label: status, bg: '#F1F5F9', text: '#475569' };
  }
  return { label: 'Unpaid', bg: '#FFFBEB', text: '#B45309' };
}

function formatDeliveryMode(mode: string) {
  if (mode === 'At Provider Location') return 'At Your Office';
  if (mode === 'At Customer Location') return 'Client Visit';
  if (mode === 'Online') return 'Online Call';
  return mode;
}

function getInitials(name?: string) {
  return (name || 'C')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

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

async function readLocalUriAsDataUrl(uri: string, mime = 'application/pdf'): Promise<string | null> {
  try {
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
    if (base64 && base64.length > 0) {
      return `data:${mime};base64,${base64}`;
    }
  } catch {
    // Fallback below
  }
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        if (res.startsWith('data:application/octet-stream') && mime) {
          resolve(res.replace('data:application/octet-stream', `data:${mime}`));
        } else {
          resolve(res);
        }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function inferMimeType(fileName?: string, reportedMime?: string): string {
  if (reportedMime && reportedMime !== 'application/octet-stream') return reportedMime;
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/pdf';
}

interface PendingDocUpdate {
  id: string;
  replaceDocId?: string;
  label: string;
  fileName: string;
  mimeType: string;
  kind: 'photo' | 'document';
  previewUrl: string;
}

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
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmt, setWithdrawAmt] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<'Bank Transfer' | 'UPI'>('Bank Transfer');
  const [withdrawDest, setWithdrawDest] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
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
    timezone: 'Asia/Kolkata',
    workingDays: 'Mon–Sat',
    hours: '10:00 AM – 06:30 PM',
    slotMins: '45',
    bufferMins: '15',
    maxDailyBookings: '8',
    blockedDates: '15 Dec 2026',
    customSlots: '',
    onlineEnabled: true,
    inPersonEnabled: true,
    temporarilyUnavailable: false,
  });

  // Support ticket & live About RPM info
  const [tktSubject, setTktSubject] = useState('');

  // Document editing & re-verification state
  const [pendingDocUpdates, setPendingDocUpdates] = useState<PendingDocUpdate[]>([]);
  const [newDocLabel, setNewDocLabel] = useState('');
  const [docChangeNote, setDocChangeNote] = useState('');
  const [docSubmitting, setDocSubmitting] = useState(false);
  const [eduEditing, setEduEditing] = useState(false);
  const [eduDraft, setEduDraft] = useState({
    degree: '',
    institution: '',
    graduationYear: '',
    registrationNo: '',
  });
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

  const availLoadedRef = useRef(false);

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
      if (me?.availability && !availLoadedRef.current) {
        availLoadedRef.current = true;
        setAvailDraft({
          timezone: me.availability.timezone || 'Asia/Kolkata',
          workingDays: me.availability.workingDays || 'Mon–Sat',
          hours: me.availability.hours || '10:00 AM – 06:30 PM',
          slotMins: String(me.availability.slotMins || 45),
          bufferMins: String(me.availability.bufferMins || 15),
          maxDailyBookings: String(me.availability.maxDailyBookings || 8),
          blockedDates: me.availability.blockedDates || 'None',
          customSlots: Array.isArray(me.availability.customSlots) ? me.availability.customSlots.join(', ') : '',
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
    const timer = setInterval(fetchState, 5000);
    return () => clearInterval(timer);
  }, [fetchState]);

  // Android hardware back button: close modals -> exit sub-screen -> return to Home tab
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (withdrawOpen) {
        setWithdrawOpen(false);
        return true;
      }
      if (detailBk) {
        setDetailBk(null);
        return true;
      }
      if (quoteTarget) {
        setQuoteTarget(null);
        return true;
      }
      if (rejectTarget) {
        setRejectTarget(null);
        return true;
      }
      if (addServiceOpen) {
        setAddServiceOpen(false);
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
  }, [withdrawOpen, detailBk, quoteTarget, rejectTarget, addServiceOpen, subScreen, activeTab]);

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
    if (bkFilter === 'Pending Bookings') return list.filter((b) => ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus));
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

  const ensureExpertAuth = useCallback(async () => {
    if (getExpertJwt()) return;
    if (session.accessToken) {
      setExpertJwt(session.accessToken);
      return;
    }
    if (session.email) {
      try {
        await loginExpertJwt({ email: session.email, password: '123456' });
      } catch {
        // Non-demo account will require fresh sign-in if token was cleared
      }
    }
  }, [session.accessToken, session.email]);

  useEffect(() => {
    void ensureExpertAuth();
  }, [ensureExpertAuth]);

  const handleCreateService = async (isDraft: boolean) => {
    if (!newSrv.name.trim() || !me) {
      Alert.alert('Validation', 'Please enter a service name.');
      return;
    }
    try {
      await ensureExpertAuth();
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
        'Your service has been sent to the Admin Panel for approval. Once approved, it will go live for customers.'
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

  const openWithdrawModal = () => {
    const avail = Number(me?.walletBalance ?? me?.pendingPayout) || 0;
    setWithdrawAmt(avail > 0 ? String(avail) : '');
    setWithdrawDest(
      withdrawMethod === 'UPI'
        ? `${(me?.email || 'expert').split('@')[0]}@okhdfcbank`
        : (me?.bankAccountMasked || 'HDFC •••• 7812')
    );
    setWithdrawOpen(true);
  };

  const handleWithdraw = async () => {
    if (!me) return;
    const avail = Number(me.walletBalance ?? me.pendingPayout) || 0;
    const amt = Math.round(Number(withdrawAmt) || 0);
    if (amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a withdrawal amount greater than ₹0.');
      return;
    }
    if (amt > avail) {
      Alert.alert('Insufficient Balance', `You can withdraw up to ₹${avail.toLocaleString('en-IN')}.`);
      return;
    }
    if (!withdrawDest.trim()) {
      Alert.alert('Destination Required', `Please enter your ${withdrawMethod === 'UPI' ? 'UPI ID' : 'bank account details'}.`);
      return;
    }
    setWithdrawing(true);
    try {
      const res = await apiRequest<{ payout: { payoutId: string }; walletBalance: number }>(`/api/v1/providers/${me.id}/withdraw`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          payoutMethod: withdrawMethod,
          accountDetails: withdrawDest.trim(),
        }),
      });
      setWithdrawOpen(false);
      await fetchState();
      Alert.alert(
        'Withdrawal Processed',
        `₹${amt.toLocaleString('en-IN')} has been transferred via ${withdrawMethod} (${res.payout.payoutId}).\nRemaining Wallet Balance: ₹${Number(res.walletBalance || 0).toLocaleString('en-IN')}.`
      );
    } catch (e) {
      Alert.alert('Withdrawal Failed', String(e));
    } finally {
      setWithdrawing(false);
    }
  };

  const handleSaveAvailability = async () => {
    if (!me) return;
    try {
      await apiRequest(`/api/v1/providers/${me.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({
          timezone: availDraft.timezone.trim() || 'Asia/Kolkata',
          workingDays: availDraft.workingDays,
          hours: availDraft.hours,
          slotMins: Number(availDraft.slotMins) || 45,
          bufferMins: Number(availDraft.bufferMins) || 15,
          maxDailyBookings: Number(availDraft.maxDailyBookings) || 8,
          blockedDates: availDraft.blockedDates,
          customSlots: availDraft.customSlots
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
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
      <AmbientBackdrop />
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          {subScreen ? (
            <TouchableOpacity onPress={() => setSubScreen(null)} style={styles.headerBackPill}>
              <Text style={styles.backText}>← Back</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.brandRow}
              activeOpacity={0.75}
              onPress={() => {
                setSubScreen(null);
                setActiveTab('profile');
              }}
              accessibilityLabel="Open Expert Profile"
            >
              <View style={styles.headerAvatar}>
                <Text style={styles.headerAvatarText}>{getInitials(me?.name || session.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.inlineRow}>
                  <MapPin size={11} color={COLORS.brandSecondary} />
                  <Text style={styles.headerSub}>
                    {me?.city || 'Chennai'} • {me?.verificationStatus || 'Active'}
                  </Text>
                </View>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {me?.name || 'RPM Expertise'}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity onPress={fetchState} style={styles.headerCircleBtn} accessibilityLabel="Sync">
            <RefreshCw size={16} color={COLORS.brandDark} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSubScreen('notifications')} style={styles.headerCircleBtn} accessibilityLabel="Notifications">
            <Bell size={17} color={COLORS.brandDark} />
            {unreadNotifs > 0 && <View style={styles.notifDot} />}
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
              <Text style={styles.label}>Timezone (IANA)</Text>
              <View style={[styles.wrap, { marginBottom: 6 }]}>
                {['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'UTC'].map((tz) => (
                  <TouchableOpacity
                    key={tz}
                    onPress={() => setAvailDraft({ ...availDraft, timezone: tz })}
                    style={[styles.chip, availDraft.timezone === tz && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, availDraft.timezone === tz && styles.chipTextActive]}>{tz}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.input}
                value={availDraft.timezone}
                onChangeText={(v) => setAvailDraft({ ...availDraft, timezone: v })}
                placeholder="e.g., Asia/Kolkata"
              />
              <Text style={styles.label}>Working Days</Text>
              <TextInput style={styles.input} value={availDraft.workingDays} onChangeText={(v) => setAvailDraft({ ...availDraft, workingDays: v })} />
              <Text style={styles.label}>Working Hours</Text>
              <TextInput style={styles.input} value={availDraft.hours} onChangeText={(v) => setAvailDraft({ ...availDraft, hours: v })} placeholder="10:00 AM – 06:30 PM" />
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
              <Text style={styles.label}>Unavailable / Blocked Dates (comma-separated)</Text>
              <TextInput style={styles.input} value={availDraft.blockedDates} onChangeText={(v) => setAvailDraft({ ...availDraft, blockedDates: v })} placeholder="e.g., 12 Dec 2026, 15 Dec 2026" />
              <Text style={styles.label}>Custom Bookable Slots (Optional — leave blank for auto)</Text>
              <TextInput
                style={styles.input}
                value={availDraft.customSlots}
                onChangeText={(v) => setAvailDraft({ ...availDraft, customSlots: v })}
                placeholder="e.g., 10:00 AM, 11:30 AM, 03:00 PM"
              />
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
            <View style={[styles.inlineRow, { marginBottom: 10, marginTop: 6 }]}>
              <Text style={[styles.sectionTitle, { marginBottom: 0, marginTop: 0 }]}>Ratings & Reviews (</Text>
              <Star size={15} color="#F59E0B" fill="#F59E0B" />
              <Text style={[styles.sectionTitle, { marginBottom: 0, marginTop: 0 }]}>{me?.rating || 4.9})</Text>
            </View>
            {myReviews.map((r) => (
              <View key={r.id} style={styles.card}>
                <View style={styles.inlineRow}>
                  <Text style={styles.cardTitle}>{r.customerName} •</Text>
                  <Star size={13} color="#F59E0B" fill="#F59E0B" />
                  <Text style={styles.cardTitle}>{r.rating}</Text>
                </View>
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

            {/* Current Verification Status & Re-Verification Notice */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={16} color={me.verificationStatus === 'Approved' ? COLORS.brandForest : '#B45309'} />
                  <Text style={styles.cardTitle}>{me.name}</Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        me.verificationStatus === 'Approved'
                          ? '#ECFDF5'
                          : me.verificationStatus === 'Pending' || me.verificationStatus === 'Under Review'
                            ? '#FEF3C7'
                            : '#FEF2F2',
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color:
                        me.verificationStatus === 'Approved'
                          ? '#047857'
                          : me.verificationStatus === 'Pending' || me.verificationStatus === 'Under Review'
                            ? '#B45309'
                            : '#B91C1C',
                    }}
                  >
                    {me.verificationStatus}
                  </Text>
                </View>
              </View>
              <Text style={styles.meta}>Account Status: {me.accountStatus}</Text>
              {Boolean(me.correctionNote) && (
                <View style={[styles.warnBox, { marginTop: 10, marginBottom: 0 }]}>
                  <Text style={styles.warnTitle}>Admin Note</Text>
                  <Text style={styles.warnText}>{me.correctionNote}</Text>
                </View>
              )}
              <View style={styles.docInfoBanner}>
                <AlertTriangle size={14} color="#92400E" style={{ marginTop: 1 }} />
                <Text style={styles.docInfoBannerText}>
                  You can update or replace your documents anytime. Submitting changes will send your profile back to Admin for re-verification and pause active listings until re-approved.
                </Text>
              </View>
            </View>

            {/* Live Verification Photo */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Camera size={15} color={COLORS.brandForest} />
                  <Text style={styles.cardTitle}>Live Verification Photo</Text>
                </View>
                {pendingDocUpdates.some((d) => d.kind === 'photo') && (
                  <Text style={styles.docStagedBadge}>New photo ready</Text>
                )}
              </View>
              <Text style={styles.meta}>
                {pendingDocUpdates.find((d) => d.kind === 'photo')?.fileName ||
                  (me.verificationDocuments || []).find((d: any) => d.kind === 'photo')?.fileName ||
                  'Verification photo on file'}
              </Text>
              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={async () => {
                    try {
                      const perm = await ImagePicker.requestCameraPermissionsAsync();
                      if (!perm.granted) {
                        Alert.alert('Camera Permission', 'Please allow camera access to take a live photo.');
                        return;
                      }
                      const res = await ImagePicker.launchCameraAsync({
                        mediaTypes: ['images'],
                        allowsEditing: true,
                        aspect: [1, 1],
                        quality: 0.65,
                        base64: true,
                      });
                      if (res.canceled || !res.assets?.[0]) return;
                      const asset = res.assets[0];
                      const mime = inferMimeType(asset.fileName || 'live_photo.jpg', asset.mimeType || 'image/jpeg');
                      const dataUrl = asset.base64
                        ? `data:${mime};base64,${asset.base64}`
                        : await readLocalUriAsDataUrl(asset.uri, mime);
                      if (!dataUrl) {
                        Alert.alert('Read Failed', 'Could not read captured photo.');
                        return;
                      }
                      const existingPhoto = (me.verificationDocuments || []).find((d: any) => d.kind === 'photo');
                      setPendingDocUpdates((prev) => [
                        ...prev.filter((x) => x.kind !== 'photo'),
                        {
                          id: `photo-${Date.now()}`,
                          replaceDocId: existingPhoto?.id,
                          label: 'Live Verification Photo',
                          fileName: asset.fileName || `live_photo_${Date.now()}.jpg`,
                          mimeType: mime,
                          kind: 'photo',
                          previewUrl: dataUrl,
                        },
                      ]);
                    } catch (e: any) {
                      Alert.alert('Camera Error', e?.message || 'Unable to capture photo.');
                    }
                  }}
                >
                  <Text style={styles.outlineBtnText}>Take Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={async () => {
                    try {
                      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                      if (!perm.granted) {
                        Alert.alert('Gallery Permission', 'Please allow gallery access to select a photo.');
                        return;
                      }
                      const res = await ImagePicker.launchImageLibraryAsync({
                        mediaTypes: ['images'],
                        allowsEditing: true,
                        aspect: [1, 1],
                        quality: 0.65,
                        base64: true,
                      });
                      if (res.canceled || !res.assets?.[0]) return;
                      const asset = res.assets[0];
                      const mime = inferMimeType(asset.fileName || 'profile_photo.jpg', asset.mimeType || 'image/jpeg');
                      const dataUrl = asset.base64
                        ? `data:${mime};base64,${asset.base64}`
                        : await readLocalUriAsDataUrl(asset.uri, mime);
                      if (!dataUrl) {
                        Alert.alert('Read Failed', 'Could not read selected photo.');
                        return;
                      }
                      const existingPhoto = (me.verificationDocuments || []).find((d: any) => d.kind === 'photo');
                      setPendingDocUpdates((prev) => [
                        ...prev.filter((x) => x.kind !== 'photo'),
                        {
                          id: `photo-${Date.now()}`,
                          replaceDocId: existingPhoto?.id,
                          label: 'Live Verification Photo',
                          fileName: asset.fileName || `profile_photo_${Date.now()}.jpg`,
                          mimeType: mime,
                          kind: 'photo',
                          previewUrl: dataUrl,
                        },
                      ]);
                    } catch (e: any) {
                      Alert.alert('Gallery Error', e?.message || 'Unable to select photo.');
                    }
                  }}
                >
                  <Text style={styles.outlineBtnText}>Choose Photo</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Submitted Verification Documents (Replaceable) */}
            <View style={styles.card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <FileText size={15} color={COLORS.brandForest} />
                <Text style={styles.cardTitle}>Submitted Documents (Private)</Text>
              </View>
              <Text style={styles.meta}>Tap Replace to upload an updated PDF or scanned image for any document.</Text>

              {((me.verificationDocuments || []).filter((d: any) => d.kind !== 'photo')).length === 0 ? (
                <Text style={[styles.meta, { marginTop: 8 }]}>
                  {(me.documentsSubmitted || []).length > 0
                    ? `On file: ${(me.documentsSubmitted || []).join(', ')}`
                    : 'No documents uploaded yet. Add one below.'}
                </Text>
              ) : (
                (me.verificationDocuments || [])
                  .filter((d: any) => d.kind !== 'photo')
                  .map((doc: any) => {
                    const staged = pendingDocUpdates.find((u) => u.replaceDocId === doc.id);
                    return (
                      <View key={doc.id} style={styles.docRowCard}>
                        <View style={styles.rowBetween}>
                          <Text style={[styles.cardTitle, { fontSize: 13, flex: 1 }]} numberOfLines={1}>
                            {doc.label || 'Verification Document'}
                          </Text>
                          {staged && <Text style={styles.docStagedBadge}>Updated</Text>}
                        </View>
                        <Text style={styles.meta} numberOfLines={1}>
                          Current: {doc.fileName} {doc.uploadedAt ? `• ${doc.uploadedAt}` : ''}
                        </Text>
                        {staged && (
                          <Text style={[styles.meta, { color: COLORS.brandForest, fontWeight: '700' }]} numberOfLines={1}>
                            New file: {staged.fileName}
                          </Text>
                        )}
                        <View style={[styles.btnRow, { marginTop: 8 }]}>
                          <TouchableOpacity
                            style={styles.docActionBtn}
                            onPress={async () => {
                              try {
                                const res = await DocumentPicker.getDocumentAsync({
                                  type: ['application/pdf', 'image/*'],
                                  copyToCacheDirectory: true,
                                });
                                if (res.canceled || !res.assets?.[0]) return;
                                const file = res.assets[0];
                                const mime = inferMimeType(file.name, file.mimeType);
                                const dataUrl = await readLocalUriAsDataUrl(file.uri, mime);
                                if (!dataUrl) {
                                  Alert.alert('Read Failed', 'Could not read the selected file.');
                                  return;
                                }
                                setPendingDocUpdates((prev) => [
                                  ...prev.filter((u) => u.replaceDocId !== doc.id),
                                  {
                                    id: `${doc.id}-v${Date.now()}`,
                                    replaceDocId: doc.id,
                                    label: doc.label || 'Verification Document',
                                    fileName: file.name || 'updated_document.pdf',
                                    mimeType: mime,
                                    kind: 'document',
                                    previewUrl: dataUrl,
                                  },
                                ]);
                              } catch (e: any) {
                                Alert.alert('Upload Error', e?.message || 'Could not pick document.');
                              }
                            }}
                          >
                            <Upload size={13} color={COLORS.brandDark} />
                            <Text style={styles.docActionBtnText}>Replace PDF / File</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.docActionBtn}
                            onPress={async () => {
                              try {
                                const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                                if (!perm.granted) {
                                  Alert.alert('Permission Needed', 'Please allow photo library access.');
                                  return;
                                }
                                const res = await ImagePicker.launchImageLibraryAsync({
                                  mediaTypes: ['images'],
                                  quality: 0.7,
                                  base64: true,
                                });
                                if (res.canceled || !res.assets?.[0]) return;
                                const asset = res.assets[0];
                                const mime = inferMimeType(asset.fileName || 'doc_scan.jpg', asset.mimeType || 'image/jpeg');
                                const dataUrl = asset.base64
                                  ? `data:${mime};base64,${asset.base64}`
                                  : await readLocalUriAsDataUrl(asset.uri, mime);
                                if (!dataUrl) {
                                  Alert.alert('Read Failed', 'Could not read image scan.');
                                  return;
                                }
                                setPendingDocUpdates((prev) => [
                                  ...prev.filter((u) => u.replaceDocId !== doc.id),
                                  {
                                    id: `${doc.id}-v${Date.now()}`,
                                    replaceDocId: doc.id,
                                    label: doc.label || 'Verification Document',
                                    fileName: asset.fileName || `scan_${Date.now()}.jpg`,
                                    mimeType: mime,
                                    kind: 'document',
                                    previewUrl: dataUrl,
                                  },
                                ]);
                              } catch (e: any) {
                                Alert.alert('Image Error', e?.message || 'Could not pick image.');
                              }
                            }}
                          >
                            <ImageIcon size={13} color={COLORS.brandDark} />
                            <Text style={styles.docActionBtnText}>Scan Image</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
              )}

              {/* Newly Added Documents staged for upload */}
              {pendingDocUpdates
                .filter((u) => u.kind === 'document' && !u.replaceDocId)
                .map((added) => (
                  <View key={added.id} style={[styles.docRowCard, { borderColor: COLORS.brandPrimary, backgroundColor: '#F5FCE6' }]}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.cardTitle, { fontSize: 13, flex: 1 }]} numberOfLines={1}>
                        {added.label}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setPendingDocUpdates((prev) => prev.filter((x) => x.id !== added.id))}
                        style={{ padding: 4 }}
                      >
                        <Trash2 size={14} color="#B91C1C" />
                      </TouchableOpacity>
                    </View>
                    <Text style={[styles.meta, { color: COLORS.brandForest, fontWeight: '700' }]} numberOfLines={1}>
                      New Document: {added.fileName}
                    </Text>
                  </View>
                ))}

              {/* Add Additional Document */}
              <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                <Text style={[styles.label, { marginTop: 0 }]}>Add Another Document</Text>
                <TextInput
                  value={newDocLabel}
                  onChangeText={setNewDocLabel}
                  placeholder="Document name (e.g., Renewed Bar License / GST Cert)"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TouchableOpacity
                  style={[styles.outlineBtn, { marginTop: 8, flexDirection: 'row', justifyContent: 'center', gap: 6 }]}
                  onPress={async () => {
                    try {
                      const res = await DocumentPicker.getDocumentAsync({
                        type: ['application/pdf', 'image/*'],
                        copyToCacheDirectory: true,
                      });
                      if (res.canceled || !res.assets?.[0]) return;
                      const file = res.assets[0];
                      const mime = inferMimeType(file.name, file.mimeType);
                      const dataUrl = await readLocalUriAsDataUrl(file.uri, mime);
                      if (!dataUrl) {
                        Alert.alert('Read Failed', 'Could not read the selected file.');
                        return;
                      }
                      const label = newDocLabel.trim() || 'Additional Verification Document';
                      setPendingDocUpdates((prev) => [
                        ...prev,
                        {
                          id: `doc-new-${Date.now()}`,
                          label,
                          fileName: file.name || 'additional_document.pdf',
                          mimeType: mime,
                          kind: 'document',
                          previewUrl: dataUrl,
                        },
                      ]);
                      setNewDocLabel('');
                    } catch (e: any) {
                      Alert.alert('Upload Error', e?.message || 'Could not pick document.');
                    }
                  }}
                >
                  <Plus size={14} color={COLORS.brandDark} />
                  <Text style={styles.outlineBtnText}>Attach New PDF / Image</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Educational Qualification */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <GraduationCap size={15} color={COLORS.brandForest} />
                  <Text style={styles.cardTitle}>Qualification Details</Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    if (!eduEditing) {
                      setEduDraft({
                        degree: me.educationalQualification?.degree || me.qualifications || '',
                        institution: me.educationalQualification?.institution || '',
                        graduationYear: me.educationalQualification?.graduationYear || '',
                        registrationNo: me.educationalQualification?.registrationNo || '',
                      });
                    }
                    setEduEditing(!eduEditing);
                  }}
                >
                  <Text style={styles.link}>{eduEditing ? 'Cancel Edit' : 'Edit'}</Text>
                </TouchableOpacity>
              </View>
              {!eduEditing ? (
                <>
                  <Text style={[styles.meta, { marginTop: 6, color: COLORS.textPrimary, fontWeight: '600' }]}>
                    {me.educationalQualification?.degree || me.qualifications}
                  </Text>
                  {me.educationalQualification?.institution ? (
                    <Text style={styles.meta}>
                      {me.educationalQualification.institution}
                      {me.educationalQualification.graduationYear ? ` • ${me.educationalQualification.graduationYear}` : ''}
                      {me.educationalQualification.registrationNo ? ` • Reg: ${me.educationalQualification.registrationNo}` : ''}
                    </Text>
                  ) : null}
                </>
              ) : (
                <View style={{ marginTop: 6 }}>
                  <Text style={styles.label}>Degree / Qualification</Text>
                  <TextInput
                    style={styles.input}
                    value={eduDraft.degree}
                    onChangeText={(v) => setEduDraft({ ...eduDraft, degree: v })}
                    placeholder="e.g., LL.B (Hons), Chartered Accountant"
                  />
                  <Text style={styles.label}>Institution / University</Text>
                  <TextInput
                    style={styles.input}
                    value={eduDraft.institution}
                    onChangeText={(v) => setEduDraft({ ...eduDraft, institution: v })}
                    placeholder="e.g., Tamil Nadu Dr. Ambedkar Law University"
                  />
                  <View style={styles.rowGap}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Year</Text>
                      <TextInput
                        style={styles.input}
                        value={eduDraft.graduationYear}
                        onChangeText={(v) => setEduDraft({ ...eduDraft, graduationYear: v })}
                        placeholder="2016"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Reg / License No.</Text>
                      <TextInput
                        style={styles.input}
                        value={eduDraft.registrationNo}
                        onChangeText={(v) => setEduDraft({ ...eduDraft, registrationNo: v })}
                        placeholder="MS/1842/2016"
                      />
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* Submit Updated Documents for Admin Re-Verification */}
            {(pendingDocUpdates.length > 0 || eduEditing) && (
              <View style={[styles.card, { borderColor: COLORS.brandForest, borderWidth: 1.5 }]}>
                <Text style={styles.cardTitle}>
                  Ready to Submit ({pendingDocUpdates.length} file update{pendingDocUpdates.length === 1 ? '' : 's'}
                  {eduEditing ? ' + qualification' : ''})
                </Text>
                <Text style={styles.meta}>
                  Submitting will reset your verification status to Pending so Admin can review and re-approve your updated credentials.
                </Text>
                <TextInput
                  style={[styles.input, { marginTop: 10 }]}
                  value={docChangeNote}
                  onChangeText={setDocChangeNote}
                  placeholder="Optional note for Admin (e.g., Renewed 2026 license)"
                  placeholderTextColor={COLORS.textMuted}
                />
                <TouchableOpacity
                  style={[styles.modalPrimaryBtn, { marginTop: 12, opacity: docSubmitting ? 0.6 : 1 }]}
                  disabled={docSubmitting}
                  onPress={() => {
                    Alert.alert(
                      'Submit for Admin Re-Verification?',
                      'Your updated documents will be sent to Admin for review. Your profile and services will be temporarily paused until Admin re-approves them.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Submit & Re-Verify',
                          onPress: async () => {
                            try {
                              setDocSubmitting(true);
                              const payload: Record<string, unknown> = {
                                mode: 'merge',
                                changeNote: docChangeNote.trim() || undefined,
                              };
                              if (pendingDocUpdates.length > 0) {
                                payload.verificationDocuments = pendingDocUpdates;
                              }
                              if (eduEditing && eduDraft.degree.trim()) {
                                payload.educationalQualification = {
                                  degree: eduDraft.degree.trim(),
                                  institution: eduDraft.institution.trim(),
                                  graduationYear: eduDraft.graduationYear.trim(),
                                  registrationNo: eduDraft.registrationNo.trim(),
                                };
                              }
                              await apiRequest(`/api/v1/providers/${me.id}/documents`, {
                                method: 'PATCH',
                                body: JSON.stringify(payload),
                              });
                              setPendingDocUpdates([]);
                              setDocChangeNote('');
                              setEduEditing(false);
                              await fetchState();
                              Alert.alert(
                                'Submitted for Re-Verification',
                                'Your updated documents have been received. Admin will review and re-approve your account shortly.'
                              );
                            } catch (e: any) {
                              Alert.alert('Submission Failed', e?.message || 'Could not submit updated documents.');
                            } finally {
                              setDocSubmitting(false);
                            }
                          },
                        },
                      ]
                    );
                  }}
                >
                  <Text style={styles.modalPrimaryBtnText}>
                    {docSubmitting ? 'Uploading & Submitting...' : 'Submit for Admin Re-Verification'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setPendingDocUpdates([]);
                    setDocChangeNote('');
                    setEduEditing(false);
                  }}
                  style={{ marginTop: 10 }}
                >
                  <Text style={{ textAlign: 'center', color: COLORS.textMuted, fontSize: 12, fontWeight: '600' }}>
                    Discard Unsaved Changes
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Verification History */}
            {Array.isArray(me.verificationHistory) && me.verificationHistory.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Verification History</Text>
                {me.verificationHistory.slice(0, 5).map((h: any) => (
                  <View key={h.id} style={styles.docHistoryRow}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.textPrimary }}>
                        {h.fromStatus ? `${h.fromStatus} → ${h.decision}` : h.decision}
                      </Text>
                      <Text style={{ fontSize: 10, color: COLORS.textMuted }}>{h.date}</Text>
                    </View>
                    <Text style={styles.meta}>{h.reason}</Text>
                  </View>
                ))}
              </View>
            )}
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

            <View style={styles.editorialHero}>
              <Image source={EXPERT_HERO_IMG} style={styles.heroArt} resizeMode="cover" />
              <View style={styles.heroBody}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroTitleLight} numberOfLines={1}>{me.name}</Text>
                    <Text style={styles.heroMetaLight} numberOfLines={1}>
                      {me.category} • {me.city}
                    </Text>
                  </View>
                  <View style={styles.limePillBadge}>
                    <Text style={styles.limePillBadgeText}>95% Profile</Text>
                  </View>
                </View>

                {/* Signature 3-Column Soft-Lime Stat Bar */}
                <View style={styles.limeStatBar}>
                  <View style={styles.limeStatCol}>
                    <View style={styles.inlineRow}>
                      <Star size={13} color="#F59E0B" fill="#F59E0B" />
                      <Text style={styles.limeStatVal}>{me.rating}</Text>
                    </View>
                    <Text style={styles.limeStatLbl}>({me.reviewsCount} reviews)</Text>
                  </View>
                  <View style={styles.limeStatDivider} />
                  <View style={styles.limeStatCol}>
                    <Text style={styles.limeStatVal}>{myBookings.filter((b) => b.isToday).length}</Text>
                    <Text style={styles.limeStatLbl}>Today</Text>
                  </View>
                  <View style={styles.limeStatDivider} />
                  <View style={styles.limeStatCol}>
                    <Text style={styles.limeStatVal}>₹{(Number(me.walletBalance ?? me.pendingPayout) || 0).toLocaleString('en-IN')}</Text>
                    <Text style={styles.limeStatLbl}>Withdrawable</Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.kpiGrid}>
              <TouchableOpacity
                style={styles.kpiBox}
                activeOpacity={0.8}
                onPress={() => {
                  setBkFilter('Pending Bookings');
                  setActiveTab('bookings');
                }}
              >
                <View style={styles.kpiIconCircle}>
                  <Bell size={16} color={COLORS.brandDark} />
                </View>
                <Text style={styles.kpiVal}>
                  {(state?.bookings || []).filter(
                    (b) => b.providerId === me.id && ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus)
                  ).length}
                </Text>
                <Text style={styles.kpiLbl}>Pending Bookings</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.kpiBox}
                activeOpacity={0.8}
                onPress={() => setActiveTab('earnings')}
              >
                <View style={styles.kpiIconCircle}>
                  <Wallet size={16} color={COLORS.brandDark} />
                </View>
                <Text style={styles.kpiVal}>₹{(me.totalEarnings || 0).toLocaleString('en-IN')}</Text>
                <Text style={styles.kpiLbl}>Net Earnings</Text>
              </TouchableOpacity>
            </View>

            {/* Quick Actions (Soft-Lime Category Tile Style) */}
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <View style={styles.quickGrid}>
              <TouchableOpacity style={styles.quickTile} onPress={() => setAddServiceOpen(true)}>
                <View style={styles.quickTileIcon}>
                  <Plus size={18} color={COLORS.brandDark} />
                </View>
                <Text style={styles.quickTileText}>Add Service</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickTile} onPress={() => setSubScreen('availability')}>
                <View style={styles.quickTileIcon}>
                  <CalendarDays size={18} color={COLORS.brandDark} />
                </View>
                <Text style={styles.quickTileText}>Availability</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickTile} onPress={() => setActiveTab('bookings')}>
                <View style={styles.quickTileIcon}>
                  <ClipboardList size={18} color={COLORS.brandDark} />
                </View>
                <Text style={styles.quickTileText}>Bookings</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickTile} onPress={() => setActiveTab('profile')}>
                <View style={styles.quickTileIcon}>
                  <User size={18} color={COLORS.brandDark} />
                </View>
                <Text style={styles.quickTileText}>Profile</Text>
              </TouchableOpacity>
            </View>

            {/* Recent Bookings & Requests */}
            <View style={[styles.rowBetween, { marginTop: 6, marginBottom: 10 }]}>
              <Text style={[styles.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>Recent Bookings</Text>
              <TouchableOpacity style={styles.inlineRow} onPress={() => setActiveTab('bookings')}>
                <Text style={styles.link}>See all</Text>
                <ChevronRight size={14} color={COLORS.brandSecondary} />
              </TouchableOpacity>
            </View>
            {myBookings.slice(0, 3).map((b) => {
              const st = getBookingStatusMeta(b.bookingStatus);
              const pay = getPaymentMeta(b.paymentStatus);
              const isOnline = b.deliveryMode === 'Online';
              return (
                <TouchableOpacity
                  key={b.id}
                  activeOpacity={0.85}
                  onPress={() => setDetailBk(b)}
                  style={[styles.reqCard, { borderLeftColor: st.accent }]}
                >
                  <View style={styles.reqTopRow}>
                    <View style={styles.reqCustomerRow}>
                      <View style={styles.reqAvatar}>
                        <Text style={styles.reqAvatarText}>{getInitials(b.customerName)}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.reqCustomerName} numberOfLines={1}>{b.customerName}</Text>
                        <Text style={styles.reqLocality} numberOfLines={1}>
                          {b.customerLocality} • {b.bookingModel === 'Quotation Request' ? 'Quote' : 'Appointment'}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                      <View style={[styles.statusDot, { backgroundColor: st.dot }]} />
                      <Text style={[styles.statusPillText, { color: st.text }]}>{st.label}</Text>
                    </View>
                  </View>

                  <Text style={styles.reqServiceTitle} numberOfLines={2}>{b.serviceName}</Text>

                  <View style={styles.reqMetaRow}>
                    <View style={styles.reqMetaItem}>
                      <Calendar size={12} color={COLORS.textSecondary} />
                      <Text style={styles.reqMetaText}>
                        {b.date}{b.time && b.time !== 'TBD' ? ` • ${b.time}` : ' • Time TBD'}
                      </Text>
                    </View>
                    <View style={styles.reqMetaItem}>
                      {isOnline ? (
                        <Video size={12} color={COLORS.textSecondary} />
                      ) : (
                        <MapPin size={12} color={COLORS.textSecondary} />
                      )}
                      <Text style={styles.reqMetaText}>{formatDeliveryMode(b.deliveryMode)}</Text>
                    </View>
                  </View>

                  {b.instructions ? (
                    <View style={styles.customerNoteBox}>
                      <Text style={styles.customerNoteLabel}>Customer Note</Text>
                      <Text style={styles.customerNoteText} numberOfLines={2}>{b.instructions}</Text>
                    </View>
                  ) : null}

                  <View style={styles.reqFooter}>
                    <View style={styles.inlineRow}>
                      <Text style={styles.reqIdMuted}>#{b.bookingId}</Text>
                      <View style={[styles.payChip, { backgroundColor: pay.bg }]}>
                        <Text style={[styles.payChipText, { color: pay.text }]}>{pay.label}</Text>
                      </View>
                    </View>
                    <View style={styles.inlineRow}>
                      <Text style={styles.reqDetailsLink}>Details</Text>
                      <ChevronRight size={13} color={COLORS.brandSecondary} />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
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
              {['All', 'Pending Bookings', 'Quotations', 'Today', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'].map((f) => (
                <TouchableOpacity key={f} onPress={() => setBkFilter(f)} style={[styles.chip, bkFilter === f && styles.chipActive]}>
                  <Text style={[styles.chipText, bkFilter === f && styles.chipTextActive]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {myBookings.map((b) => {
              const st = getBookingStatusMeta(b.bookingStatus);
              const pay = getPaymentMeta(b.paymentStatus);
              return (
              <View key={b.id} style={[styles.reqCard, { borderLeftColor: st.accent }]}>
                <View style={styles.reqTopRow}>
                  <View style={styles.reqCustomerRow}>
                    <View style={styles.reqAvatar}>
                      <Text style={styles.reqAvatarText}>{getInitials(b.customerName)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reqCustomerName} numberOfLines={1}>{b.customerName}</Text>
                      <Text style={styles.reqLocality} numberOfLines={1}>{b.customerLocality} • #{b.bookingId}</Text>
                    </View>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                    <View style={[styles.statusDot, { backgroundColor: st.dot }]} />
                    <Text style={[styles.statusPillText, { color: st.text }]}>{st.label}</Text>
                  </View>
                </View>
                <Text style={styles.reqServiceTitle}>{b.serviceName}</Text>
                <View style={styles.reqMetaRow}>
                  <View style={styles.reqMetaItem}>
                    <Calendar size={12} color={COLORS.textSecondary} />
                    <Text style={styles.reqMetaText}>{b.date} • {b.time}</Text>
                  </View>
                  <View style={styles.reqMetaItem}>
                    {b.deliveryMode === 'Online' ? (
                      <Video size={12} color={COLORS.textSecondary} />
                    ) : (
                      <MapPin size={12} color={COLORS.textSecondary} />
                    )}
                    <Text style={styles.reqMetaText}>{formatDeliveryMode(b.deliveryMode)}</Text>
                  </View>
                </View>
                <View style={[styles.inlineRow, { marginTop: 8, justifyContent: 'space-between' }]}>
                  <View style={[styles.payChip, { backgroundColor: pay.bg }]}>
                    <Text style={[styles.payChipText, { color: pay.text }]}>{pay.label}</Text>
                  </View>
                  <Text style={styles.meta}>Total ₹{b.totalAmount} • Net ₹{b.expertNet}</Text>
                </View>
                {b.instructions ? (
                  <View style={styles.customerNoteBox}>
                    <Text style={styles.customerNoteLabel}>Customer Note</Text>
                    <Text style={styles.customerNoteText}>{b.instructions}</Text>
                  </View>
                ) : null}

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
                  <View style={{ marginTop: 12, gap: 8 }}>
                    <SlideToAccept
                      label="Slide to accept"
                      onAccept={() => handleBookingUpdate(b.id, { bookingStatus: 'Confirmed', reason: 'Accepted by expert' })}
                    />
                    <TouchableOpacity
                      style={[styles.modalOutlineBtn, { borderColor: COLORS.redText, paddingVertical: 9 }]}
                      onPress={() => { setRejectTarget(b); setRejectReason(''); }}
                    >
                      <Text style={[styles.outlineBtnText, { color: COLORS.redText }]}>Reject Request</Text>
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
              );
            })}
          </>
        )}

        {/* TAB 4: EARNINGS */}
        {!subScreen && activeTab === 'earnings' && me && (() => {
          const walletBal = Number(me.walletBalance ?? me.pendingPayout) || 0;
          const totalEarned = Number(me.totalEarnings) || 0;
          const totalWithdrawn = Number(me.withdrawnTotal) || Math.max(0, totalEarned - walletBal);
          return (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroSub}>AVAILABLE WALLET BALANCE (WITHDRAW ANYTIME)</Text>
              <Text style={styles.heroTitle}>₹{walletBal.toLocaleString('en-IN')}</Text>
              <Text style={styles.heroSub}>
                Total Earned: ₹{(animatedEarnings || totalEarned).toLocaleString('en-IN')} • Withdrawn: ₹{totalWithdrawn.toLocaleString('en-IN')}
              </Text>
              <TouchableOpacity
                style={[styles.withdrawHeroBtn, walletBal <= 0 && { opacity: 0.55 }]}
                onPress={openWithdrawModal}
                disabled={walletBal <= 0}
              >
                <Wallet size={16} color={COLORS.brandDark} />
                <Text style={styles.withdrawHeroBtnText}>
                  {walletBal > 0 ? 'Withdraw Money Now' : 'No Balance to Withdraw'}
                </Text>
              </TouchableOpacity>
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
                  <Text style={styles.cardTitle}>Automatic Commission & Wallet Split</Text>
                  <Text style={styles.meta}>• When a customer pays, the category commission % is transferred directly to Admin and the remaining net amount is credited to your wallet immediately.</Text>
                  <Text style={styles.meta}>• Withdraw any amount from your wallet to your Bank Account or UPI anytime.</Text>
                  <Text style={styles.meta}>• Default Account: {me.bankAccountMasked}</Text>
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
                  <Text style={styles.meta}>
                    Customer Paid ₹{(b.totalAmount || 0).toLocaleString('en-IN')} → Admin ({b.commissionPct || 14}%: ₹{(b.commissionAmount || 0).toLocaleString('en-IN')}) • Your Wallet: ₹{(b.expertNet || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
              ))}

            {earnTab === 'Payouts' && (
              <>
                {walletBal > 0 && (
                  <TouchableOpacity style={[styles.modalPrimaryBtn, { marginBottom: 12 }]} onPress={openWithdrawModal}>
                    <Text style={styles.modalPrimaryBtnText}>+ Withdraw Available Balance (₹{walletBal.toLocaleString('en-IN')})</Text>
                  </TouchableOpacity>
                )}
                {myPayouts.map((p) => (
                  <View key={p.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.mono}>{p.payoutId}</Text>
                      <Text style={styles.badge}>{p.status}</Text>
                    </View>
                    <Text style={[styles.cardTitle, { marginTop: 4 }]}>Withdrawn / Payable: ₹{(p.netPayable ?? p.payableAmount ?? 0).toLocaleString('en-IN')}</Text>
                    <Text style={styles.meta}>{p.period}</Text>
                    {p.accountDetails ? <Text style={styles.meta}>To: {p.accountDetails}</Text> : null}
                  </View>
                ))}
              </>
            )}
          </>
          );
        })()}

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
              <View style={{ marginTop: 10, gap: 6 }}>
                {(aboutInfo.highlights || []).map((h) => (
                  <View key={h} style={styles.inlineRow}>
                    <CheckCircle2 size={14} color={COLORS.brandSecondary} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.brandSecondary, flex: 1 }}>{h}</Text>
                  </View>
                ))}
              </View>
            </View>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Contact Details</Text>
              <Text style={styles.cardTitle}>{aboutInfo.companyName}</Text>
              <View style={[styles.inlineRow, { marginTop: 6 }]}>
                <MapPin size={14} color={COLORS.brandSecondary} />
                <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>{aboutInfo.address}</Text>
              </View>
              <View style={[styles.inlineRow, { marginTop: 5 }]}>
                <Phone size={14} color={COLORS.brandSecondary} />
                <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>Helpline: {aboutInfo.helpline}</Text>
              </View>
              <View style={[styles.inlineRow, { marginTop: 5 }]}>
                <Smartphone size={14} color={COLORS.brandSecondary} />
                <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>Support Desk: {aboutInfo.supportPhone}</Text>
              </View>
              <View style={[styles.inlineRow, { marginTop: 5 }]}>
                <Mail size={14} color={COLORS.brandSecondary} />
                <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>Email: {aboutInfo.email}</Text>
              </View>
              <View style={[styles.inlineRow, { marginTop: 5 }]}>
                <Globe size={14} color={COLORS.brandSecondary} />
                <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>Website: {aboutInfo.website}</Text>
              </View>
              <View style={[styles.inlineRow, { marginTop: 5 }]}>
                <Clock size={14} color={COLORS.brandSecondary} />
                <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>Support Hours: {aboutInfo.supportHours}</Text>
              </View>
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
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.cardTitle}>{me.name}</Text>
                  <Text style={styles.meta}>{me.title} • {me.category}</Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        me.verificationStatus === 'Approved'
                          ? '#ECFDF5'
                          : me.verificationStatus === 'Pending' || me.verificationStatus === 'Under Review'
                            ? '#FEF3C7'
                            : '#FEF2F2',
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color:
                        me.verificationStatus === 'Approved'
                          ? '#047857'
                          : me.verificationStatus === 'Pending' || me.verificationStatus === 'Under Review'
                            ? '#B45309'
                            : '#B91C1C',
                    }}
                  >
                    {me.verificationStatus}
                  </Text>
                </View>
              </View>
              <Text style={styles.meta}>{me.qualifications}</Text>
              <Text style={styles.meta}>Localities: {(me.serviceableLocalities || []).join(', ')}</Text>
            </View>

            {/* Section 1: Expert Account & Practice */}
            <Text style={styles.profileSectionLabel}>MY ACCOUNT & PRACTICE</Text>
            <View style={styles.profileGroupCard}>
              {[
                { label: 'Availability & Blocked Dates', sub: 'Working hours, slots & leave mode', target: 'availability' as SubScreen, Icon: CalendarDays },
                { label: 'Verification Status & Documents', sub: 'View, replace or add KYC documents', target: 'verification' as SubScreen, Icon: ShieldCheck },
                { label: 'Ratings & Customer Reviews', sub: 'Client feedback & star ratings', target: 'reviews' as SubScreen, Icon: Star },
                { label: 'Notifications', sub: 'Booking alerts & admin updates', target: 'notifications' as SubScreen, Icon: Bell },
                { label: 'Help & Support', sub: 'Raise or track support tickets', target: 'support' as SubScreen, Icon: ClipboardList },
              ].map((row, idx, arr) => {
                const RowIcon = row.Icon;
                return (
                  <TouchableOpacity
                    key={row.label}
                    style={[styles.profileMenuRow, idx < arr.length - 1 && styles.profileMenuRowBorder]}
                    onPress={() => setSubScreen(row.target)}
                  >
                    <View style={styles.profileMenuIconWrap}>
                      <RowIcon size={17} color={COLORS.brandForest} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{row.label}</Text>
                      <Text style={styles.meta}>{row.sub}</Text>
                    </View>
                    <ChevronRight size={17} color={COLORS.textMuted} />
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Clear Separation: About Company Section */}
            <View style={styles.profileSectionDivider} />
            <Text style={styles.profileSectionLabel}>ABOUT COMPANY</Text>
            <View style={styles.profileCompanyCard}>
              <View style={styles.rowBetween}>
                <RpmLogo variant="light" size="sm" subtitle="EXPERTISE PORTAL" />
                <Text style={styles.badge}>v1.0.0</Text>
              </View>
              <Text style={[styles.cardTitle, { marginTop: 10 }]}>{aboutInfo.companyName}</Text>
              <Text style={[styles.meta, { lineHeight: 18, marginTop: 4 }]}>{aboutInfo.heroSummary}</Text>

              <View style={styles.profileCompanyMetaBox}>
                <View style={styles.inlineRow}>
                  <Phone size={13} color={COLORS.brandForest} />
                  <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>Helpline: {aboutInfo.helpline}</Text>
                </View>
                <View style={styles.inlineRow}>
                  <Mail size={13} color={COLORS.brandForest} />
                  <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>{aboutInfo.email}</Text>
                </View>
                <View style={styles.inlineRow}>
                  <Clock size={13} color={COLORS.brandForest} />
                  <Text style={[styles.meta, { marginTop: 0, flex: 1 }]}>{aboutInfo.supportHours}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.profileCompanyLinkBtn}
                onPress={() => setSubScreen('about')}
              >
                <Text style={styles.profileCompanyLinkText}>View Full About & Contact Details</Text>
                <ChevronRight size={15} color={COLORS.brandForest} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={[styles.outlineBtn, { borderColor: COLORS.redText, marginTop: 14 }]} onPress={onLogout}>
              <Text style={[styles.outlineBtnText, { color: COLORS.redText }]}>Logout</Text>
            </TouchableOpacity>
          </>
        )}
        </Animated.View>
      </ScrollView>

      {/* FIVE BOTTOM TABS: Clean White Bar with Electric Lime Active Circle */}
      <View style={styles.bottomBarWrap}>
        <View style={styles.bottomBar}>
          {(
            [
              { key: 'home', label: 'Home', Icon: Home },
              { key: 'services', label: 'Services', Icon: Wrench },
              { key: 'bookings', label: 'Bookings', Icon: Calendar },
              { key: 'earnings', label: 'Earnings', Icon: Wallet },
              { key: 'profile', label: 'Profile', Icon: User },
            ] as { key: BottomTab; label: string; Icon: React.ComponentType<{ size?: number; color?: string; fill?: string; strokeWidth?: number }> }[]
          ).map(({ key, label, Icon }) => {
            const active = activeTab === key && !subScreen;
            return (
              <TouchableOpacity
                key={key}
                style={styles.bottomItem}
                accessibilityLabel={label}
                onPress={() => {
                  setSubScreen(null);
                  setActiveTab(key);
                }}
              >
                <View style={[styles.bottomActiveCircle, active && styles.bottomActiveCircleOn]}>
                  <Icon
                    size={21}
                    color={active ? '#111815' : '#6B7280'}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Withdraw Funds Modal */}
      <Modal visible={withdrawOpen} animationType="slide" transparent onRequestClose={() => setWithdrawOpen(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { paddingBottom: Platform.OS === 'ios' ? 30 : 24 }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Withdraw Funds</Text>
              <TouchableOpacity onPress={() => setWithdrawOpen(false)} style={styles.modalCloseIconBtn}>
                <X size={18} color={COLORS.brandDark} />
              </TouchableOpacity>
            </View>
            {(() => {
              const avail = Number(me?.walletBalance ?? me?.pendingPayout) || 0;
              return (
                <>
                  <View style={styles.detailInfoBox}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.detailInfoLabel}>Available to Withdraw</Text>
                      <Text style={{ fontSize: 16, fontWeight: '900', color: COLORS.brandDark }}>
                        ₹{avail.toLocaleString('en-IN')}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.label}>Withdrawal Amount (₹)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={withdrawAmt}
                    onChangeText={(t) => setWithdrawAmt(t.replace(/[^0-9]/g, ''))}
                    placeholder="Enter amount to withdraw"
                  />
                  <View style={[styles.wrap, { marginTop: 8 }]}>
                    {[
                      { label: '25%', val: Math.max(1, Math.round(avail * 0.25)) },
                      { label: '50%', val: Math.max(1, Math.round(avail * 0.5)) },
                      { label: 'Max (100%)', val: avail },
                    ].map((opt) => (
                      <TouchableOpacity
                        key={opt.label}
                        style={[styles.chip, Number(withdrawAmt) === opt.val && styles.chipActive]}
                        onPress={() => setWithdrawAmt(String(opt.val))}
                      >
                        <Text style={[styles.chipText, Number(withdrawAmt) === opt.val && styles.chipTextActive]}>
                          {opt.label} • ₹{opt.val.toLocaleString('en-IN')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Transfer Method</Text>
                  <View style={styles.wrap}>
                    {(['Bank Transfer', 'UPI'] as const).map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[styles.chip, withdrawMethod === m && styles.chipActive]}
                        onPress={() => {
                          setWithdrawMethod(m);
                          setWithdrawDest(
                            m === 'UPI'
                              ? `${(me?.email || 'expert').split('@')[0]}@okhdfcbank`
                              : (me?.bankAccountMasked || 'HDFC •••• 7812')
                          );
                        }}
                      >
                        <Text style={[styles.chipText, withdrawMethod === m && styles.chipTextActive]}>{m}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>{withdrawMethod === 'UPI' ? 'UPI ID' : 'Bank Account'}</Text>
                  <TextInput
                    style={styles.input}
                    value={withdrawDest}
                    onChangeText={setWithdrawDest}
                    placeholder={withdrawMethod === 'UPI' ? 'e.g., name@okhdfcbank' : 'Bank account details'}
                  />

                  <View style={styles.modalActionsCol}>
                    <TouchableOpacity style={styles.modalPrimaryBtn} onPress={handleWithdraw} disabled={withdrawing}>
                      <Text style={styles.modalPrimaryBtnText}>
                        {withdrawing ? 'Processing Transfer...' : `Withdraw ₹${(Number(withdrawAmt) || 0).toLocaleString('en-IN')} Now`}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.modalSecondaryBtn} onPress={() => setWithdrawOpen(false)}>
                      <Text style={styles.modalSecondaryBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Add Service Modal */}
      <Modal visible={addServiceOpen} animationType="slide" transparent onRequestClose={() => setAddServiceOpen(false)}>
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
      <Modal visible={!!rejectTarget} animationType="slide" transparent onRequestClose={() => setRejectTarget(null)}>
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
      <Modal visible={!!quoteTarget} animationType="slide" transparent onRequestClose={() => setQuoteTarget(null)}>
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
      <Modal visible={!!detailBk} animationType="slide" transparent onRequestClose={() => setDetailBk(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { paddingBottom: Platform.OS === 'ios' ? 30 : 24 }]}>
            {detailBk && (() => {
              const st = getBookingStatusMeta(detailBk.bookingStatus);
              const pay = getPaymentMeta(detailBk.paymentStatus);
              const isOnline = detailBk.deliveryMode === 'Online';
              const isNewQuote = detailBk.bookingModel === 'Quotation Request' && detailBk.quotationStatus === 'New Request';
              const isPendingReply = detailBk.bookingStatus === 'Awaiting Provider Response';
              const isConfirmed = detailBk.bookingStatus === 'Confirmed';
              const isInProgress = detailBk.bookingStatus === 'In Progress';
              return (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={styles.sheetHandle} />

                  <View style={styles.modalHeaderRow}>
                    <View style={styles.inlineRow}>
                      <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                        <View style={[styles.statusDot, { backgroundColor: st.dot }]} />
                        <Text style={[styles.statusPillText, { color: st.text }]}>{st.label}</Text>
                      </View>
                      <Text style={styles.reqIdMuted}>#{detailBk.bookingId}</Text>
                    </View>
                    <TouchableOpacity onPress={() => setDetailBk(null)} style={styles.modalCloseIconBtn} accessibilityLabel="Close">
                      <X size={18} color={COLORS.brandDark} />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.modalTitle}>{detailBk.serviceName}</Text>

                  <View style={styles.modalCustomerStrip}>
                    <View style={styles.reqAvatar}>
                      <Text style={styles.reqAvatarText}>{getInitials(detailBk.customerName)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reqCustomerName}>{detailBk.customerName}</Text>
                      <Text style={styles.reqLocality}>
                        {detailBk.customerLocality} • {detailBk.bookingModel}
                      </Text>
                    </View>
                    <View style={[styles.payChip, { backgroundColor: pay.bg }]}>
                      <Text style={[styles.payChipText, { color: pay.text }]}>{pay.label}</Text>
                    </View>
                  </View>

                  <View style={styles.detailInfoBox}>
                    <View style={styles.detailInfoRow}>
                      <Calendar size={14} color={COLORS.brandSecondary} />
                      <Text style={styles.detailInfoLabel}>Schedule:</Text>
                      <Text style={styles.detailInfoVal}>
                        {detailBk.date}{detailBk.time && detailBk.time !== 'TBD' ? ` • ${detailBk.time}` : ' • Time TBD'}
                      </Text>
                    </View>
                    <View style={styles.detailInfoRow}>
                      {isOnline ? (
                        <Video size={14} color={COLORS.brandSecondary} />
                      ) : (
                        <MapPin size={14} color={COLORS.brandSecondary} />
                      )}
                      <Text style={styles.detailInfoLabel}>{formatDeliveryMode(detailBk.deliveryMode)}:</Text>
                      <Text style={styles.detailInfoVal} numberOfLines={2}>{detailBk.locationOrMeeting}</Text>
                    </View>
                    <View style={styles.detailInfoRow}>
                      <Wallet size={14} color={COLORS.brandSecondary} />
                      <Text style={styles.detailInfoLabel}>Amount:</Text>
                      <Text style={styles.detailInfoVal}>
                        Total ₹{(detailBk.totalAmount || 0).toLocaleString('en-IN')} • Your Net ₹{(detailBk.expertNet || 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.customerNoteBox, { marginTop: 12 }]}>
                    <Text style={styles.customerNoteLabel}>Customer Comments & Requirements</Text>
                    <Text style={styles.customerNoteText}>
                      {detailBk.instructions ? detailBk.instructions : 'No additional comments provided by the customer.'}
                    </Text>
                  </View>

                  {/* Contextual Booking Actions */}
                  <View style={styles.modalActionsCol}>
                    {isNewQuote && (
                      <TouchableOpacity
                        style={styles.modalPrimaryBtn}
                        onPress={() => {
                          const target = detailBk;
                          setDetailBk(null);
                          setQuoteTarget(target);
                          setQuoteAmt(String(target.totalAmount || 3400));
                        }}
                      >
                        <Text style={styles.modalPrimaryBtnText}>Submit Quotation</Text>
                      </TouchableOpacity>
                    )}

                    {isPendingReply && (
                      <View style={{ gap: 10 }}>
                        <SlideToAccept
                          label="Slide to accept"
                          onAccept={() => {
                            handleBookingUpdate(detailBk.id, { bookingStatus: 'Confirmed', reason: 'Accepted by expert' });
                            setDetailBk(null);
                          }}
                        />
                        <TouchableOpacity
                          style={[styles.modalOutlineBtn, { borderColor: COLORS.redText, flex: 0 }]}
                          onPress={() => {
                            const target = detailBk;
                            setDetailBk(null);
                            setRejectTarget(target);
                            setRejectReason('');
                          }}
                        >
                          <Text style={[styles.modalOutlineBtnText, { color: COLORS.redText }]}>Reject Request</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {isConfirmed && (
                      <TouchableOpacity
                        style={styles.modalPrimaryBtn}
                        onPress={() => {
                          handleBookingUpdate(detailBk.id, { bookingStatus: 'In Progress', reason: 'Session started by expert' });
                          setDetailBk(null);
                        }}
                      >
                        <Text style={styles.modalPrimaryBtnText}>Start Session</Text>
                      </TouchableOpacity>
                    )}

                    {isInProgress && (
                      <TouchableOpacity
                        style={styles.modalPrimaryBtn}
                        onPress={() => {
                          handleBookingUpdate(detailBk.id, { bookingStatus: 'Completed', reason: 'Session completed by expert' });
                          setDetailBk(null);
                        }}
                      >
                        <Text style={styles.modalPrimaryBtnText}>Mark Completed</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity style={styles.modalSecondaryBtn} onPress={() => setDetailBk(null)}>
                      <Text style={styles.modalSecondaryBtnText}>Close</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              );
            })()}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F6FAF2' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 8 : 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(227, 242, 193, 0.7)',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.mintLight, borderWidth: 1.5, borderColor: COLORS.mintBorder, alignItems: 'center', justifyContent: 'center' },
  headerAvatarText: { fontSize: 13, fontWeight: '800', color: COLORS.brandDark },
  headerBackPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F4F5F3' },
  headerCircleBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F4F5F3', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  notifDot: { position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: 4, backgroundColor: '#EF4444', borderWidth: 1.5, borderColor: '#FFFFFF' },
  brandBadge: { width: 36, height: 36, borderRadius: 12, backgroundColor: COLORS.brandDark, alignItems: 'center', justifyContent: 'center' },
  brandBadgeText: { color: COLORS.brandPrimary, fontWeight: '900', fontSize: 13 },
  headerTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  headerSub: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.brandDark },
  iconPill: { backgroundColor: '#F4F5F3', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99 },
  iconPillText: { fontSize: 11, fontWeight: '800', color: COLORS.brandDark },
  errorBanner: { backgroundColor: COLORS.redBg, paddingHorizontal: 14, paddingVertical: 8 },
  errorText: { fontSize: 11, color: COLORS.redText, fontWeight: '600' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 10 },
  warnBox: { backgroundColor: COLORS.amberBg, borderRadius: 16, padding: 14, marginBottom: 14 },
  warnTitle: { fontSize: 13, fontWeight: '800', color: COLORS.amberText },
  warnText: { fontSize: 12, color: COLORS.amberText, marginTop: 2 },
  editorialHero: { backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: 22, overflow: 'hidden', marginBottom: 14, borderWidth: 1, borderColor: 'rgba(227, 242, 193, 0.85)', ...SHADOW.card },
  hero: { backgroundColor: COLORS.brandDark, borderRadius: 22, padding: 20, marginBottom: 14, ...SHADOW.card },
  heroArt: { width: '100%', height: 148, backgroundColor: '#F3F4F6' },
  heroBody: { padding: 14 },
  heroTitleLight: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  heroMetaLight: { fontSize: 12, fontWeight: '500', color: COLORS.textSecondary, marginTop: 2 },
  limePillBadge: { backgroundColor: COLORS.mintLight, borderWidth: 1, borderColor: COLORS.mintBorder, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  limePillBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.brandDark },
  limeStatBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.mintLight, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 8, marginTop: 12, borderWidth: 1, borderColor: COLORS.mintBorder },
  limeStatCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  limeStatVal: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  limeStatLbl: { fontSize: 11, fontWeight: '500', color: COLORS.textSecondary, marginTop: 2 },
  limeStatDivider: { width: 1, height: 28, backgroundColor: '#DCECC0' },
  aboutArt: { width: 112, height: 112, borderRadius: 22, marginTop: 14, alignSelf: 'center', borderWidth: 2, borderColor: COLORS.brandPrimary },
  heroTitle: { color: COLORS.white, fontSize: 22, fontWeight: '800', marginTop: 4 },
  heroSub: { color: '#D1D5DB', fontSize: 11, fontWeight: '600', marginTop: 3 },
  withdrawHeroBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  withdrawHeroBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.brandDark },
  kpiGrid: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  kpiBox: { flex: 1, backgroundColor: COLORS.white, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card },
  kpiIconCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.mintLight, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  kpiVal: { fontSize: 19, fontWeight: '800', color: COLORS.textPrimary },
  kpiLbl: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  quickGrid: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  quickTile: { flex: 1, backgroundColor: COLORS.mintLight, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.mintBorder, gap: 6 },
  quickTileIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.brandPrimary, alignItems: 'center', justifyContent: 'center' },
  quickTileText: { fontSize: 11, fontWeight: '700', color: COLORS.brandDark, textAlign: 'center' },
  quickBtn: { width: '48%', backgroundColor: COLORS.mintLight, borderRadius: 16, padding: 13, borderWidth: 1, borderColor: COLORS.mintBorder, alignItems: 'center' },
  quickBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10, marginTop: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowGap: { flexDirection: 'row', gap: 8 },
  card: { backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: 18, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(236, 238, 235, 0.9)', ...SHADOW.card },
  reqCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: '#E3ECE7',
    borderLeftWidth: 3.5,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  reqTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  reqCustomerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  reqAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.mintLight,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqAvatarText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  reqCustomerName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  reqLocality: { fontSize: 11, color: COLORS.textSecondary, marginTop: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  reqServiceTitle: { fontSize: 13, fontWeight: '600', color: '#1E293B', marginTop: 10, lineHeight: 18 },
  reqMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  reqMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  reqMetaText: { fontSize: 11.5, fontWeight: '500', color: '#475569' },
  reqFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  reqIdMuted: { fontSize: 11, fontWeight: '600', color: COLORS.textMuted },
  payChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  payChipText: { fontSize: 10, fontWeight: '700' },
  reqDetailsLink: { fontSize: 11.5, fontWeight: '700', color: COLORS.brandSecondary },
  customerNoteBox: {
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F4FBF7',
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  customerNoteLabel: { fontSize: 10, fontWeight: '800', color: COLORS.brandSecondary, textTransform: 'uppercase', marginBottom: 2 },
  customerNoteText: { fontSize: 12, color: COLORS.textPrimary, lineHeight: 17 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  mono: { fontSize: 11, fontWeight: '800', color: COLORS.brandSecondary },
  badge: { fontSize: 10, fontWeight: '800', color: COLORS.brandDark, backgroundColor: COLORS.mintLight, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  link: { fontSize: 12, fontWeight: '700', color: COLORS.brandSecondary },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: COLORS.surfaceBg, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 13, color: COLORS.textPrimary },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { backgroundColor: '#F4F5F3', borderWidth: 1, borderColor: COLORS.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginRight: 4 },
  chipActive: { backgroundColor: COLORS.brandForest, borderColor: COLORS.brandForest },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.white, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  outlineBtn: { flex: 1, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.white, borderRadius: 999, paddingVertical: 11, alignItems: 'center' },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.brandDark },
  solidBtn: { flex: 1, backgroundColor: COLORS.brandDark, borderRadius: 999, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  smallSolidBtn: { backgroundColor: COLORS.brandDark, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  solidBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.white },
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
  modalBg: { flex: 1, backgroundColor: 'rgba(11,31,27,0.55)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 2, borderTopColor: COLORS.brandPrimary, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, maxHeight: '88%', ...SHADOW.floating },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 12 },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  modalCloseIconBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.surfaceBg, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, lineHeight: 22 },
  modalCustomerStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  detailInfoBox: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 8 },
  detailInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  detailInfoLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  detailInfoVal: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary, flex: 1 },
  modalActionsCol: { marginTop: 16, gap: 10 },
  modalActionRow: { flexDirection: 'row', gap: 10 },
  modalPrimaryBtn: { backgroundColor: COLORS.brandDark, borderRadius: 999, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  modalPrimaryBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.white },
  modalOutlineBtn: { flex: 1, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.white, borderRadius: 999, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  modalOutlineBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.brandDark },
  modalSecondaryBtn: { backgroundColor: '#F4F5F3', borderWidth: 1, borderColor: COLORS.border, borderRadius: 999, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  modalSecondaryBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 132, marginTop: 14, paddingTop: 10 },
  chartCol: { flex: 1, alignItems: 'center', gap: 5 },
  chartTrack: { width: 22, height: 84, borderRadius: 99, backgroundColor: COLORS.mintLight, justifyContent: 'flex-end', overflow: 'hidden' },
  chartFill: { width: '100%', borderRadius: 99 },
  chartAmt: { fontSize: 9, fontWeight: '700', color: COLORS.textSecondary },
  chartDay: { fontSize: 10, fontWeight: '700', color: COLORS.brandDark },
  docInfoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  docInfoBannerText: { flex: 1, fontSize: 11, color: '#92400E', lineHeight: 16 },
  docRowCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceBg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  docStagedBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.brandForest,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  docActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    borderRadius: 999,
    paddingVertical: 8,
  },
  docActionBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.brandDark },
  docHistoryRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  profileSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: COLORS.textMuted,
    marginTop: 10,
    marginBottom: 8,
    marginLeft: 4,
  },
  profileGroupCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SHADOW.card,
  },
  profileMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  profileMenuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  profileMenuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.mintLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileSectionDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginTop: 16,
    marginBottom: 4,
  },
  profileCompanyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    ...SHADOW.card,
  },
  profileCompanyMetaBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  profileCompanyLinkBtn: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: COLORS.mintLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileCompanyLinkText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.brandForest,
  },
});
