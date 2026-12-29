import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  MapPin,
  Bell,
  User,
  Bookmark,
  Calendar,
  Scale,
  Star,
  BadgeCheck,
  Sparkles,
  MessageSquare,
  PlusCircle,
  LogOut,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { RpmLogo } from './components/RpmLogo';
import { Modal } from './components/Modal';
import { AuthModal } from './components/AuthModal';
import {
  BookingCheckoutModal,
  RescheduleModal,
  ExpertProfileModal,
} from './components/BookingAndRescheduleModals';
import { api, getSavedSession, clearSession, verifyStoredSession } from './services/apiClient';

export default function App() {
  const [page, setPage] = useState('home'); // home | explore | compare | bookings | saved | notifications | account | support | request
  const [user, setUser] = useState(() => getSavedSession()?.user || null);
  const [authOpen, setAuthOpen] = useState(false);

  // Live backend marketplace state (single source of truth on :8080)
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [cities, setCities] = useState([]);
  const [categories, setCategories] = useState([]);
  const [expertiseList, setExpertiseList] = useState([]);
  const [experts, setExperts] = useState([]);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [aboutInfo, setAboutInfo] = useState({
    companyName: 'RPM Services Technologies Pvt. Ltd.',
    tagline: 'Connecting people with expertise',
    heroSummary: "Connecting people with verified independent experts and professional services — seamlessly online, at the expert's location, or at your doorstep.",
    description: 'RPM is a multi-category professional services and expertise marketplace built to make discovering, comparing, and booking trusted specialists effortless. Starting in Chennai and expanding across India, every expert on RPM goes through credential and identity verification so you can book with confidence.',
    highlights: [
      'Verified Qualifications & Profiles',
      'Compare Up to 4 Experts Side-by-Side',
      'Scheduled, Instant & Quote Bookings',
      'Easy Rescheduling & Clear Pricing',
    ],
    address: '42, Sardar Patel Road, Adyar, Chennai, Tamil Nadu 600020',
    helpline: '+91 44 4812 9300',
    supportPhone: '+91 98409 72145',
    email: 'support@rpmplatform.in',
    website: 'www.rpmplatform.in',
    supportHours: 'Mon – Sat, 9:00 AM – 8:00 PM IST',
  });

  // Location & Global Search
  const [selectedLocality, setSelectedLocality] = useState('Adyar');
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [expFilter, setExpFilter] = useState('All');
  const [deliveryFilter, setDeliveryFilter] = useState('All');
  const [minRating, setMinRating] = useState(0);
  const [maxPrice, setMaxPrice] = useState(10000);
  const [sortBy, setSortBy] = useState('relevance');
  const [explorePage, setExplorePage] = useState(1);

  // Compare Experts (up to 4) & Saved
  const [compareIds, setCompareIds] = useState([]);
  const [compareData, setCompareData] = useState([]);
  const [savedExperts, setSavedExperts] = useState(() => JSON.parse(localStorage.getItem('rpm_web_saved_exp') || '[]'));
  const [savedServices, setSavedServices] = useState(() => JSON.parse(localStorage.getItem('rpm_web_saved_srv') || '[]'));

  // Modals
  const [selectedExpert, setSelectedExpert] = useState(null);
  const [selectedServiceDetail, setSelectedServiceDetail] = useState(null);
  const [checkoutService, setCheckoutService] = useState(null);
  const [rescheduleBooking, setRescheduleBooking] = useState(null);
  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Bookings filter
  const [bookingTab, setBookingTab] = useState('All');

  // Support & Service Request forms
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketCat, setTicketCat] = useState('Booking Issue');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  useEffect(() => {
    localStorage.setItem('rpm_web_saved_exp', JSON.stringify(savedExperts));
  }, [savedExperts]);
  useEffect(() => {
    localStorage.setItem('rpm_web_saved_srv', JSON.stringify(savedServices));
  }, [savedServices]);

  const loadAllFromBackend = useCallback(async () => {
    try {
      setApiError('');
      const [cits, cats, exps, provs, srvs, state, reqs, about] = await Promise.all([
        api('/api/v1/public/service-areas'),
        api('/api/v1/public/categories'),
        api('/api/v1/public/expertise'),
        api('/api/v1/public/providers'),
        api('/api/v1/public/services'),
        api('/api/v1/state'),
        api('/api/v1/service-requests'),
        api('/api/v1/public/about').catch(() => null),
      ]);
      setCities(cits || []);
      setCategories(cats || []);
      setExpertiseList(exps || []);
      setExperts(provs || []);
      setServices(srvs || []);
      setBookings(state?.bookings || []);
      setReviews(state?.reviews || []);
      setNotifications((state?.notifications || []).filter((n) => !n.audience || n.audience === 'customer'));
      setTickets(state?.tickets || []);
      setServiceRequests(reqs || []);
      if (about?.companyName) setAboutInfo((prev) => ({ ...prev, ...about }));
    } catch (err) {
      setApiError(err.message || 'Unable to connect to shared RPM backend on http://localhost:8080.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (checkoutService && (!user || !getSavedSession()?.token)) {
      setCheckoutService(null);
      showToast('Please sign in to book this service.');
      setAuthOpen(true);
    }
  }, [checkoutService, user]);

  useEffect(() => {
    if (rescheduleBooking && (!user || !getSavedSession()?.token)) {
      setRescheduleBooking(null);
      showToast('Please sign in to reschedule this booking.');
      setAuthOpen(true);
    }
  }, [rescheduleBooking, user]);

  useEffect(() => {
    verifyStoredSession().then((verifiedUser) => {
      setUser(verifiedUser);
    });
  }, []);

  const requireAuth = (actionLabel, fn) => {
    if (!user || !getSavedSession()?.token) {
      showToast(`Please sign in to ${actionLabel}.`);
      setAuthOpen(true);
      return;
    }
    fn();
  };

  const openCheckout = (srv) => {
    requireAuth('book this service', () => setCheckoutService(srv));
  };

  const openReschedule = (bk) => {
    requireAuth('reschedule this booking', () => setRescheduleBooking(bk));
  };

  useEffect(() => {
    loadAllFromBackend();
    const t = setInterval(loadAllFromBackend, 8000);
    return () => clearInterval(t);
  }, [loadAllFromBackend]);

  // Live Compare fetch
  useEffect(() => {
    if (compareIds.length === 0) {
      setCompareData([]);
      return;
    }
    api(`/api/v1/public/providers/compare?ids=${encodeURIComponent(compareIds.join(','))}`)
      .then((res) => setCompareData(res.experts || []))
      .catch(() => {});
  }, [compareIds]);

  const toggleCompare = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) {
        showToast('You can compare up to 4 experts at a time.');
        return prev;
      }
      showToast('Added expert to Compare list.');
      return [...prev, id];
    });
  };

  const toggleSaveExpert = (id) => setSavedExperts((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleSaveService = (id) => setSavedServices((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  // Live backend-filtered Explore services (same endpoint & filters as Customer App)
  const [filteredServices, setFilteredServices] = useState([]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (catFilter !== 'All') params.set('category', catFilter);
    if (expFilter !== 'All') params.set('expertise', expFilter);
    if (deliveryFilter !== 'All') params.set('deliveryMode', deliveryFilter);
    if (minRating > 0) params.set('minRating', String(minRating));
    if (maxPrice > 0 && maxPrice < 10000) params.set('maxPrice', String(maxPrice));
    if (sortBy !== 'relevance') params.set('sort', sortBy);
    const qs = params.toString();

    api(`/api/v1/public/services${qs ? `?${qs}` : ''}`)
      .then((list) => {
        if (active && Array.isArray(list)) setFilteredServices(list);
      })
      .catch(() => {
        if (active) setFilteredServices(services);
      });
    return () => {
      active = false;
    };
  }, [services, searchQuery, catFilter, expFilter, deliveryFilter, maxPrice, minRating, sortBy]);

  const openExpertProfile = (exp) => {
    setSelectedExpert(exp);
    if (!exp?.id) return;
    api(`/api/v1/public/providers/${exp.id}`)
      .then((live) => {
        if (live?.id) setSelectedExpert((prev) => (prev && prev.id === exp.id ? { ...prev, ...live } : prev));
      })
      .catch(() => {});
  };

  const openServiceDetail = (srv) => {
    setSelectedServiceDetail(srv);
    if (!srv?.id) return;
    api(`/api/v1/public/services/${srv.id}`)
      .then((live) => {
        if (live?.id) setSelectedServiceDetail((prev) => (prev && prev.id === srv.id ? { ...prev, ...live } : prev));
      })
      .catch(() => {});
  };

  // Send deduplicated search analytics event to backend
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) return;
    const t = setTimeout(() => {
      api('/api/v1/analytics/events', {
        method: 'POST',
        body: JSON.stringify({
          query: q,
          categoryName: catFilter !== 'All' ? catFilter : 'Uncategorised',
          expertiseName: q,
          city: 'Chennai',
          locality: selectedLocality,
          resultsCount: filteredServices.length,
        }),
      }).catch(() => {});
    }, 900);
    return () => clearTimeout(t);
  }, [searchQuery, catFilter, selectedLocality, filteredServices.length]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(filteredServices.length / pageSize));
  const pagedServices = filteredServices.slice((explorePage - 1) * pageSize, explorePage * pageSize);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleCancelBooking = async (bk) => {
    try {
      const res = await api(`/api/v1/bookings/${bk.bookingId}/cancel`, {
        method: 'PATCH',
        body: JSON.stringify({
          actor: user?.name || bk.customerName,
          role: 'Customer',
          reason: 'Cancelled by customer via RPM Booking Website',
        }),
      });
      showToast(
        res?.refundAmount > 0
          ? `Booking ${bk.bookingId} cancelled. Refund ₹${Number(res.refundAmount).toLocaleString('en-IN')} initiated.`
          : `Booking ${bk.bookingId} cancelled under policy.`
      );
      loadAllFromBackend();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewBooking || !reviewComment.trim()) return;
    try {
      await api('/api/v1/reviews', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: reviewBooking.bookingId,
          providerId: reviewBooking.providerId,
          providerName: reviewBooking.providerName,
          serviceName: reviewBooking.serviceName,
          customerName: user?.name || reviewBooking.customerName,
          rating: reviewStars,
          comment: reviewComment.trim(),
        }),
      });
      setReviewBooking(null);
      setReviewComment('');
      showToast('Review published & synced to Admin Panel and Expertise App!');
      loadAllFromBackend();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!ticketSubj.trim()) return;
    try {
      await api('/api/v1/tickets', {
        method: 'POST',
        body: JSON.stringify({
          requester: user?.name || 'Website Customer',
          category: ticketCat,
          subject: ticketSubj.trim(),
        }),
      });
      setTicketSubj('');
      showToast('Support ticket submitted to Chennai Support Desk.');
      loadAllFromBackend();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleCreateServiceRequest = async (e) => {
    e.preventDefault();
    if (!reqTitle.trim() || !reqDesc.trim()) return;
    if (!user || !getSavedSession()?.token) {
      showToast('Please sign in to submit a service request.');
      setAuthOpen(true);
      return;
    }
    try {
      await api('/api/v1/service-requests', {
        method: 'POST',
        body: JSON.stringify({
          title: reqTitle.trim(),
          description: reqDesc.trim(),
          city: 'Chennai',
          locality: selectedLocality,
          customerName: user?.name || 'Website Customer',
        }),
      });
      setReqTitle('');
      setReqDesc('');
      showToast('Service request submitted for Admin review & Demand Analytics!');
      loadAllFromBackend();
    } catch (err) {
      showToast(err.message);
    }
  };

  const navItems = [
    { key: 'home', label: 'Home' },
    { key: 'explore', label: 'Explore' },
    { key: 'compare', label: `Compare (${compareIds.length})` },
    { key: 'bookings', label: 'My Bookings' },
    { key: 'saved', label: 'Saved' },
    { key: 'request', label: 'Request Service' },
    { key: 'support', label: 'Support' },
    { key: 'about', label: 'About' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#14120E] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 rpm-glass-nav shadow-[0_2px_14px_rgba(23,61,53,0.04)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <button onClick={() => setPage('home')} className="cursor-pointer">
              <RpmLogo variant="light" subtitle="SERVICES MARKETPLACE" size="sm" />
            </button>
            <div className="hidden md:flex items-center gap-1.5 rounded-full border border-[#DDCDAF] bg-[#F5EEE2] px-3 py-1 text-xs font-semibold text-[#14120E]">
              <MapPin className="h-3.5 w-3.5 text-[#BA9F71]" />
              <select value={selectedLocality} onChange={(e) => setSelectedLocality(e.target.value)} className="bg-transparent font-bold focus:outline-none">
                {(cities.length ? cities : [{ locality: 'Adyar', city: 'Chennai' }]).map((c) => (
                  <option key={c.locality} value={c.locality}>{c.locality}, {c.city}</option>
                ))}
              </select>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((n) => (
              <button
                key={n.key}
                onClick={() => setPage(n.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  page === n.key ? 'bg-[#14120E] text-white' : 'text-slate-600 hover:bg-[#F5EEE2] hover:text-[#14120E]'
                }`}
              >
                {n.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button onClick={() => setPage('notifications')} className="relative rounded-xl border border-[#DDCDAF] bg-[#F5EEE2] p-2 text-[#14120E] cursor-pointer" title="Notifications">
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#BA9F71] text-[10px] font-extrabold text-[#14120E]">
                  {unreadCount}
                </span>
              )}
            </button>
            {user ? (
              <button onClick={() => setPage('account')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#14120E] px-3 py-2 text-xs font-bold text-white cursor-pointer">
                <User className="h-3.5 w-3.5 text-[#BA9F71]" /> {user.name.split(' ')[0]}
              </button>
            ) : (
              <button onClick={() => setAuthOpen(true)} className="rounded-xl bg-[#BA9F71] px-3.5 py-2 text-xs font-extrabold text-[#14120E] hover:bg-[#80632F] cursor-pointer">
                Login / Sign Up
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="flex lg:hidden overflow-x-auto gap-1.5 border-t border-[#E9E0D0] px-4 py-2 bg-white">
          {navItems.map((n) => (
            <button key={n.key} onClick={() => setPage(n.key)} className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${page === n.key ? 'bg-[#14120E] text-white' : 'bg-[#F7F3EC] text-slate-600'}`}>
              {n.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {apiError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            <span>{apiError}</span>
            <button onClick={loadAllFromBackend} className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-white cursor-pointer">
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-[#BA9F71] bg-[#14120E] px-4 py-3 text-xs font-bold text-white shadow-xl">
            {toast}
          </div>
        )}

        {loading && (
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rpm-skeleton h-28" />
            <div className="rpm-skeleton h-28" />
            <div className="rpm-skeleton h-28" />
          </div>
        )}

        {/* A. HOME PAGE */}
        {page === 'home' && (
          <div className="rpm-enter space-y-8">
            {/* Hero Banner */}
            <section className="rpm-hero-surface rounded-3xl p-6 sm:p-10 text-white shadow-[0_20px_50px_rgba(23,61,53,0.22)] border border-[#BA9F71]/25 relative overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#BA9F71]/20 px-3 py-1 text-xs font-bold text-[#E6D9BF]">
                    <Sparkles className="h-3.5 w-3.5 text-[#BA9F71]" /> ✨ Connecting people with verified expertise in {selectedLocality}, Chennai
                  </span>
                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold leading-tight">
                    Discover, Compare &amp; Book Verified Experts Online or In-Person
                  </h1>
                  <p className="text-sm text-[#E6D9BF]/85">
                    Synchronized live with the RPM Customer App, Expertise App, and Admin Panel. Book scheduled sessions, instant requests, or custom quotations.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && setPage('explore')}
                        placeholder="Search expertise, services, or verified experts..."
                        className="w-full rounded-xl bg-white py-2.5 pl-10 pr-4 text-sm text-[#14120E] focus:outline-none"
                      />
                    </div>
                    <button onClick={() => setPage('explore')} className="rounded-xl bg-[#BA9F71] px-6 py-2.5 text-sm font-extrabold text-[#14120E] hover:bg-[#80632F] cursor-pointer">
                      🚀 Explore Services
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {[
                      { emoji: '🔥', label: 'Trending', cat: 'All' },
                      { emoji: '⚖️', label: 'Legal', cat: 'Legal Services' },
                      { emoji: '💼', label: 'Business', cat: 'Business Consulting' },
                      { emoji: '💻', label: 'Tech', cat: 'Technology & IT' },
                      { emoji: '🎓', label: 'Coaching', cat: 'Career & Education' },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        onClick={() => { setCatFilter(chip.cat); setPage('explore'); }}
                        className="group inline-flex items-center gap-1.5 rounded-full border border-[#BA9F71]/35 bg-white/10 px-3 py-1 text-xs font-bold text-[#E6D9BF] hover:bg-[#BA9F71] hover:text-[#14120E] cursor-pointer"
                      >
                        <span className="rpm-emoji-pop">{chip.emoji}</span> {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="lg:col-span-5">
                  <div className="relative rounded-2xl overflow-hidden border border-[#BA9F71]/30 shadow-2xl">
                    <img
                      src="/images/rpm-hero-experts.jpg"
                      alt="RPM Verified Experts Consultation"
                      className="w-full h-56 sm:h-64 object-cover"
                    />
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-xl bg-[#14120E]/90 backdrop-blur px-3.5 py-2 text-[11px] font-bold text-[#E6D9BF] border border-[#BA9F71]/40">
                      <span>🛡️ 100% Credential Verified</span>
                      <span className="text-[#BA9F71]">⭐ 4.9 Avg Rating</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Mode of Consultation */}
            <section className="space-y-3">
              <h2 className="font-display text-lg font-extrabold text-[#14120E]">Mode of Consultation</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { mode: 'Online', title: '🎥 Online Consultation', desc: 'Secure video or audio session from anywhere.' },
                  { mode: 'At Provider Location', title: '🏢 At Provider Location', desc: 'Visit the expert’s verified Chennai office.' },
                  { mode: 'At Customer Location', title: '🏠 At Customer Location', desc: 'Expert visits your serviceable address.' },
                ].map((m) => (
                  <button
                    key={m.mode}
                    onClick={() => { setDeliveryFilter(m.mode); setPage('explore'); }}
                    className="rpm-card rpm-card-hover p-4 text-left cursor-pointer"
                  >
                    <div className="font-display text-sm font-bold text-[#14120E]">{m.title}</div>
                    <p className="mt-1 text-xs text-slate-500">{m.desc}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Dynamic Areas of Expertise */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-[#14120E]">Areas of Expertise</h2>
                <button onClick={() => setPage('explore')} className="text-xs font-bold text-[#80632F] cursor-pointer">View All →</button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {expertiseList.map((ea) => (
                  <button
                    key={ea.id}
                    onClick={() => { setExpFilter(ea.name); setPage('explore'); }}
                    className="rpm-card rpm-card-hover p-4 text-left cursor-pointer"
                  >
                    <span className="inline-block rounded-full bg-[#E6D9BF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#14120E]">{ea.categoryName}</span>
                    <div className="mt-2 font-display text-sm font-bold text-[#14120E]">{ea.name}</div>
                    <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">{ea.description}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Featured Verified Experts */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-[#14120E]">Recommended Verified Experts</h2>
                <button onClick={() => setPage('compare')} className="text-xs font-bold text-[#80632F] cursor-pointer">⚖️ Compare ({compareIds.length}/4)</button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {experts.map((exp) => {
                  const hasPhoto = Boolean(exp.profilePhotoUrl && !exp.profilePhotoUrl.startsWith('data:image/svg'));
                  const isComp = compareIds.includes(exp.id);
                  return (
                    <div key={exp.id} className="rpm-card rpm-card-hover p-4 flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {hasPhoto ? (
                          <img src={exp.profilePhotoUrl} alt={exp.name} className="h-12 w-12 rounded-xl border-2 border-[#BA9F71] object-cover" />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#14120E] font-display text-sm font-extrabold text-[#BA9F71]">
                            {exp.initials || exp.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 font-bold text-sm text-[#14120E] truncate">
                            {exp.name} <BadgeCheck className="h-4 w-4 shrink-0 text-[#BA9F71]" />
                          </div>
                          <div className="text-xs font-semibold text-[#80632F] truncate">{exp.title}</div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-bold text-amber-600">★ {exp.rating} ({exp.reviewsCount})</span>
                            <span>• {exp.experienceYears} yrs</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => openExpertProfile(exp)} className="flex-1 rounded-xl border border-[#DDCDAF] py-2 text-xs font-bold text-[#14120E] hover:bg-[#F5EEE2] cursor-pointer">
                          View Profile
                        </button>
                        <button onClick={() => toggleCompare(exp.id)} className={`rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${isComp ? 'bg-[#14120E] text-[#BA9F71]' : 'border border-[#DDCDAF] bg-[#F5EEE2] text-[#14120E]'}`}>
                          {isComp ? '✓ Comparing' : '+ Compare'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Popular Services */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-[#14120E]">Popular Published Services</h2>
                <button onClick={() => setPage('request')} className="text-xs font-bold text-[#80632F] cursor-pointer">Need another service? Request →</button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {services.map((srv) => (
                  <div key={srv.id} className="rpm-card rpm-card-hover p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-[#E6D9BF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#14120E]">{srv.category} • {srv.pricingModel}</span>
                        <span className="font-display text-base font-extrabold text-[#14120E]">₹{srv.customerPrice || srv.providerPrice}</span>
                      </div>
                      <h3 className="mt-2 font-display text-sm font-bold text-[#14120E]">{srv.name}</h3>
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">{srv.description}</p>
                      <div className="mt-2 text-[11px] font-semibold text-[#80632F]">{srv.providerName} • {srv.durationMins} mins • {(srv.deliveryModes || []).join(' / ')}</div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => openServiceDetail(srv)} className="flex-1 rounded-xl border border-[#DDCDAF] py-2 text-xs font-bold text-[#14120E] cursor-pointer">Details</button>
                      <button onClick={() => setCheckoutService(srv)} className="flex-1 rounded-xl bg-[#BA9F71] py-2 text-xs font-extrabold text-[#14120E] cursor-pointer">Book Now</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* B. EXPLORE & SEARCH */}
        {page === 'explore' && (
          <div className="rpm-enter space-y-5">
            <div className="rpm-card p-4 space-y-3">
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-6">
                <input value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setExplorePage(1); }} placeholder="Search service, expertise, or expert..." className="md:col-span-2 rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3.5 py-2 text-xs" />
                <select value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setExplorePage(1); }} className="rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-xs">
                  <option value="All">All Categories</option>
                  {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
                <select value={expFilter} onChange={(e) => { setExpFilter(e.target.value); setExplorePage(1); }} className="rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-xs">
                  <option value="All">All Expertise</option>
                  {expertiseList.map((ea) => <option key={ea.id} value={ea.name}>{ea.name}</option>)}
                </select>
                <select value={deliveryFilter} onChange={(e) => { setDeliveryFilter(e.target.value); setExplorePage(1); }} className="rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-xs">
                  <option value="All">All Delivery Modes</option>
                  <option value="Online">Online</option>
                  <option value="At Provider Location">At Provider Location</option>
                  <option value="At Customer Location">At Customer Location</option>
                </select>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-xs">
                  <option value="relevance">Sort: Relevance</option>
                  <option value="rating">Sort: Highest Rated</option>
                  <option value="price-asc">Sort: Price Low → High</option>
                  <option value="price-desc">Sort: Price High → Low</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2">Max Price: <strong>₹{maxPrice}</strong>
                    <input type="range" min={500} max={10000} step={250} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="accent-[#BA9F71]" />
                  </label>
                  <label className="flex items-center gap-2">Min Rating:
                    <select value={minRating} onChange={(e) => setMinRating(Number(e.target.value))} className="rounded-lg border border-[#E9E0D0] px-2 py-1">
                      <option value={0}>Any</option>
                      <option value={4}>4.0+ ★</option>
                      <option value={4.5}>4.5+ ★</option>
                    </select>
                  </label>
                </div>
                <button onClick={() => { setSearchQuery(''); setCatFilter('All'); setExpFilter('All'); setDeliveryFilter('All'); setMinRating(0); setMaxPrice(10000); }} className="font-bold text-[#80632F] cursor-pointer">
                  Reset Filters
                </button>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 animate-pulse">
                {[1, 2, 3].map((i) => <div key={i} className="rpm-card h-44" />)}
              </div>
            ) : pagedServices.length === 0 ? (
              <div className="rpm-card p-8 text-center space-y-2">
                <div className="font-display text-base font-bold text-[#14120E]">No matching services found</div>
                <p className="text-xs text-slate-500">Can't find the expertise you need? Submit a custom Service Request for our team.</p>
                <button onClick={() => setPage('request')} className="rounded-xl bg-[#BA9F71] px-4 py-2 text-xs font-extrabold text-[#14120E] cursor-pointer">Request Unlisted Service</button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {pagedServices.map((srv) => (
                    <div key={srv.id} className="rpm-card rpm-card-hover p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-[#E6D9BF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#14120E]">{srv.category}</span>
                          <span className="font-display text-base font-extrabold text-[#14120E]">₹{srv.customerPrice || srv.providerPrice}</span>
                        </div>
                        <h3 className="mt-2 font-display text-sm font-bold text-[#14120E]">{srv.name}</h3>
                        <p className="mt-1 text-xs text-slate-500">{srv.description}</p>
                        <div className="mt-2 text-[11px] font-semibold text-[#80632F]">{srv.providerName} • {(srv.deliveryModes || []).join(' / ')}</div>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => toggleCompare(srv.providerId)} className="rounded-xl border border-[#DDCDAF] px-2.5 py-2 text-[11px] font-bold text-[#14120E] cursor-pointer">
                          {compareIds.includes(srv.providerId) ? '✓' : '+ Compare'}
                        </button>
                        <button onClick={() => toggleSaveService(srv.id)} className="rounded-xl border border-[#DDCDAF] px-2.5 py-2 text-[11px] font-bold text-[#14120E] cursor-pointer">
                          {savedServices.includes(srv.id) ? 'Saved' : 'Save'}
                        </button>
                        <button onClick={() => setCheckoutService(srv)} className="flex-1 rounded-xl bg-[#BA9F71] py-2 text-xs font-extrabold text-[#14120E] cursor-pointer">Book Now</button>
                      </div>
                    </div>
                  ))}
                </div>
                {totalPages > 1 && (
                  <div className="flex justify-center gap-2 pt-2">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                      <button key={n} onClick={() => setExplorePage(n)} className={`h-8 w-8 rounded-lg text-xs font-bold cursor-pointer ${explorePage === n ? 'bg-[#14120E] text-white' : 'border border-[#DDCDAF] bg-white'}`}>{n}</button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* C. COMPARE EXPERTS */}
        {page === 'compare' && (
          <div className="rpm-enter space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-xl font-extrabold text-[#14120E]">⚖️ Compare Verified Experts ({compareData.length}/4)</h1>
                <p className="text-xs text-slate-500">Live side-by-side comparison retrieved from the shared RPM backend</p>
              </div>
              {compareIds.length > 0 && (
                <button onClick={() => setCompareIds([])} className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 cursor-pointer">Clear All</button>
              )}
            </div>

            {compareData.length === 0 ? (
              <div className="rpm-card p-10 text-center space-y-3">
                <Scale className="mx-auto h-10 w-10 text-[#BA9F71]" />
                <h2 className="font-display text-base font-bold text-[#14120E]">No Experts Selected for Comparison</h2>
                <p className="text-xs text-slate-500">Click "+ Compare" on up to 4 experts from Home or Explore to compare qualifications, ratings, pricing, delivery modes, and next available slots.</p>
                <button onClick={() => setPage('home')} className="rounded-xl bg-[#BA9F71] px-5 py-2 text-xs font-extrabold text-[#14120E] cursor-pointer">Browse Experts</button>
              </div>
            ) : (
              <div className="rpm-card overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E9E0D0] bg-[#F5EEE2]">
                      <th className="p-3 font-bold text-[#14120E] w-44">Attribute</th>
                      {compareData.map((e) => (
                        <th key={e.id} className="p-3 min-w-52">
                          <div className="flex items-center justify-between">
                            <span className="font-display text-sm font-extrabold text-[#14120E]">{e.name}</span>
                            <button onClick={() => toggleCompare(e.id)} className="text-rose-600 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                          <div className="text-[11px] font-medium text-[#80632F]">{e.title}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E0D0]">
                    {[
                      ['Expertise', (e) => `${e.category} • ${e.expertiseArea}`],
                      ['Verification', (e) => (e.verified ? '✓ Admin Verified' : 'Pending')],
                      ['Rating & Reviews', (e) => `★ ${e.rating ?? 'N/A'} (${e.reviewsCount} reviews)`],
                      ['Experience', (e) => (e.experienceYears ? `${e.experienceYears} years` : 'Not provided')],
                      ['Qualifications', (e) => e.qualifications],
                      ['Pricing', (e) => (e.startingPrice ? `From ₹${e.startingPrice}` : 'Custom')],
                      ['Delivery Modes', (e) => (e.deliveryModes || []).join(' • ')],
                      ['Service Coverage', (e) => (e.serviceableLocalities || []).join(', ')],
                      ['Next Available Slot', (e) => e.nextAvailableSlot],
                      ['Booking Policy', (e) => e.bookingPolicy],
                    ].map(([label, fn]) => (
                      <tr key={label}>
                        <td className="p-3 font-bold text-[#14120E] bg-[#F7F3EC]">{label}</td>
                        {compareData.map((e) => <td key={e.id} className="p-3 text-slate-700">{fn(e)}</td>)}
                      </tr>
                    ))}
                    <tr>
                      <td className="p-3 font-bold text-[#14120E] bg-[#F7F3EC]">Actions</td>
                      {compareData.map((e) => (
                        <td key={e.id} className="p-3">
                          <div className="flex gap-2">
                            <button onClick={() => openExpertProfile(experts.find((x) => x.id === e.id) || e)} className="rounded-lg border border-[#DDCDAF] px-2.5 py-1.5 font-bold text-[#14120E] cursor-pointer">Profile</button>
                            <button onClick={() => { const s = services.find((x) => x.providerId === e.id); if (s) setCheckoutService(s); }} className="rounded-lg bg-[#BA9F71] px-3 py-1.5 font-extrabold text-[#14120E] cursor-pointer">Book Now</button>
                          </div>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* G. MY BOOKINGS & H. EASY RESCHEDULING */}
        {page === 'bookings' && (
          <div className="rpm-enter space-y-4">
            <h1 className="font-display text-xl font-extrabold text-[#14120E]">My Bookings</h1>
            <div className="flex flex-wrap gap-2">
              {['All', 'Pending', 'Confirmed', 'In Progress', 'Completed', 'Rescheduled', 'Cancelled'].map((tab) => (
                <button key={tab} onClick={() => setBookingTab(tab)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${bookingTab === tab ? 'bg-[#14120E] text-white' : 'border border-[#DDCDAF] bg-white text-[#14120E]'}`}>
                  {tab}
                </button>
              ))}
            </div>
            <div className="space-y-3">
              {bookings
                .filter((b) => {
                  if (bookingTab === 'All') return true;
                  if (bookingTab === 'Pending') return ['Requested', 'Awaiting Provider Response'].includes(b.bookingStatus);
                  return b.bookingStatus === bookingTab;
                })
                .map((b) => (
                  <div key={b.id} className="rpm-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-extrabold text-[#80632F]">{b.bookingId}</span>
                        <span className="rounded-full bg-[#E6D9BF] px-2.5 py-0.5 font-bold text-[#14120E]">{b.bookingStatus}</span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">Payment: {b.paymentStatus}</span>
                      </div>
                      <div className="font-display text-sm font-bold text-[#14120E]">{b.serviceName}</div>
                      <div className="text-slate-600">{b.providerName} • {b.date} at {b.time} • {b.deliveryMode} • ₹{b.totalAmount}</div>
                      {b.originalDate && <div className="text-[11px] font-semibold text-[#80632F]">Original slot: {b.originalDate} at {b.originalTime}</div>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {['Confirmed', 'Requested', 'Awaiting Provider Response', 'Rescheduled'].includes(b.bookingStatus) && (
                        <button onClick={() => setRescheduleBooking(b)} className="rounded-xl bg-[#E6D9BF] border border-[#DDCDAF] px-3 py-2 font-bold text-[#14120E] cursor-pointer">
                          Reschedule
                        </button>
                      )}
                      {['Confirmed', 'Requested', 'Awaiting Provider Response'].includes(b.bookingStatus) && (
                        <button onClick={() => handleCancelBooking(b)} className="rounded-xl border border-rose-200 px-3 py-2 font-bold text-rose-700 cursor-pointer">
                          Cancel
                        </button>
                      )}
                      {b.bookingStatus === 'Completed' && (
                        <button onClick={() => setReviewBooking(b)} className="rounded-xl bg-[#BA9F71] px-3 py-2 font-extrabold text-[#14120E] cursor-pointer">
                          Write Review
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* I. SAVED */}
        {page === 'saved' && (
          <div className="rpm-enter grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <h2 className="font-display text-lg font-extrabold text-[#14120E]">Saved Experts ({savedExperts.length})</h2>
              {experts.filter((e) => savedExperts.includes(e.id)).length === 0 ? (
                <div className="rpm-card p-6 text-xs text-slate-500">No saved experts yet.</div>
              ) : (
                experts.filter((e) => savedExperts.includes(e.id)).map((e) => (
                  <div key={e.id} className="rpm-card p-4 flex items-center justify-between text-xs">
                    <div><div className="font-bold text-[#14120E]">{e.name}</div><div className="text-slate-500">{e.title}</div></div>
                    <div className="flex gap-2">
                      <button onClick={() => openExpertProfile(e)} className="rounded-lg bg-[#BA9F71] px-3 py-1.5 font-extrabold text-[#14120E] cursor-pointer">Profile</button>
                      <button onClick={() => toggleSaveExpert(e.id)} className="rounded-lg border border-rose-200 px-2.5 py-1.5 font-bold text-rose-700 cursor-pointer">Remove</button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="space-y-3">
              <h2 className="font-display text-lg font-extrabold text-[#14120E]">Saved Services ({savedServices.length})</h2>
              {services.filter((s) => savedServices.includes(s.id)).length === 0 ? (
                <div className="rpm-card p-6 text-xs text-slate-500">No saved services yet.</div>
              ) : (
                services.filter((s) => savedServices.includes(s.id)).map((s) => (
                  <div key={s.id} className="rpm-card p-4 flex items-center justify-between text-xs">
                    <div><div className="font-bold text-[#14120E]">{s.name}</div><div className="text-slate-500">{s.providerName} • ₹{s.customerPrice || s.providerPrice}</div></div>
                    <div className="flex gap-2">
                      <button onClick={() => setCheckoutService(s)} className="rounded-lg bg-[#BA9F71] px-3 py-1.5 font-extrabold text-[#14120E] cursor-pointer">Book Now</button>
                      <button onClick={() => toggleSaveService(s.id)} className="rounded-lg border border-rose-200 px-2.5 py-1.5 font-bold text-rose-700 cursor-pointer">Remove</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* J. NOTIFICATIONS */}
        {page === 'notifications' && (
          <div className="rpm-enter space-y-4">
            <h1 className="font-display text-xl font-extrabold text-[#14120E]">Notifications ({unreadCount} Unread)</h1>
            <div className="space-y-2.5">
              {notifications.length === 0 ? (
                <div className="rpm-card p-6 text-xs text-slate-500">No notifications yet.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className={`rpm-card p-4 flex items-center justify-between text-xs ${!n.read ? 'border-[#BA9F71] bg-[#F5EEE2]/50' : ''}`}>
                    <div>
                      <div className="font-bold text-[#14120E]">{n.title}</div>
                      <div className="text-slate-600 mt-0.5">{n.message}</div>
                      <div className="text-[10px] text-slate-400 mt-1">{n.date || n.time}</div>
                    </div>
                    <button
                      onClick={async () => {
                        await api(`/api/v1/notifications/${n.id}`, { method: 'PATCH', body: JSON.stringify({ read: !n.read }) }).catch(() => {});
                        loadAllFromBackend();
                      }}
                      className="rounded-lg border border-[#DDCDAF] bg-white px-3 py-1.5 font-bold text-[#14120E] cursor-pointer"
                    >
                      {n.read ? 'Mark Unread' : 'Mark Read'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* K. CUSTOMER ACCOUNT */}
        {page === 'account' && (
          <div className="rpm-enter space-y-4 max-w-2xl">
            <h1 className="font-display text-xl font-extrabold text-[#14120E]">Customer Account</h1>
            {!user ? (
              <div className="rpm-card p-6 space-y-3 text-xs">
                <p>Sign in with your mobile OTP or email to view your profile, bookings, and receipts.</p>
                <button onClick={() => setAuthOpen(true)} className="rounded-xl bg-[#BA9F71] px-5 py-2.5 font-extrabold text-[#14120E] cursor-pointer">Login / Sign Up</button>
              </div>
            ) : (
              <div className="rpm-card p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-display text-lg font-extrabold text-[#14120E]">{user.name}</div>
                    <div className="text-slate-500">{user.email} • {user.phone || 'Verified Customer'}</div>
                    <div className="text-[#80632F] font-semibold mt-1">Default Service Area: {selectedLocality}, Chennai</div>
                  </div>
                  <button onClick={() => { clearSession(); setUser(null); showToast('Logged out.'); }} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 font-bold text-rose-700 cursor-pointer">
                    <LogOut className="h-3.5 w-3.5" /> Logout
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* M. SUPPORT */}
        {page === 'support' && (
          <div className="rpm-enter grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
            <form onSubmit={handleCreateTicket} className="rpm-card p-5 space-y-3">
              <h2 className="font-display text-base font-extrabold text-[#14120E]">Contact Support / Raise Ticket</h2>
              <select value={ticketCat} onChange={(e) => setTicketCat(e.target.value)} className="w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2">
                <option>Booking Issue</option>
                <option>Payment / Refund</option>
                <option>Rescheduling Help</option>
                <option>Expert Complaint</option>
              </select>
              <textarea rows={3} required value={ticketSubj} onChange={(e) => setTicketSubj(e.target.value)} placeholder="Describe your issue..." className="w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] p-3" />
              <button type="submit" className="rounded-xl bg-[#BA9F71] px-5 py-2.5 font-extrabold text-[#14120E] cursor-pointer">Submit Ticket</button>
            </form>
            <div className="space-y-3">
              <h2 className="font-display text-base font-extrabold text-[#14120E]">My Support Tickets ({tickets.length})</h2>
              {tickets.map((t) => (
                <div key={t.id} className="rpm-card p-4">
                  <div className="flex justify-between font-bold">
                    <span className="font-mono text-[#80632F]">{t.ticketId}</span>
                    <span className="rounded-full bg-[#E6D9BF] px-2.5 py-0.5 text-[#14120E]">{t.status}</span>
                  </div>
                  <div className="font-bold text-[#14120E] mt-1">{t.subject}</div>
                  <div className="text-slate-500 mt-1">Reply: {t.reply}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* N. SERVICE REQUEST (UNLISTED EXPERTISE / SERVICE) */}
        {page === 'request' && (
          <div className="rpm-enter grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
            <form onSubmit={handleCreateServiceRequest} className="rpm-card p-5 space-y-3">
              <h2 className="font-display text-base font-extrabold text-[#14120E]">Request an Unlisted Expertise or Service</h2>
              <p className="text-slate-500">Submitted requests go directly to the RPM Admin Panel & Demand Analytics so we can onboard verified experts in your locality.</p>
              <input required value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} placeholder="Expertise or Service Needed (e.g., Vastu Architecture, Drone Survey...)" className="w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2.5" />
              <textarea rows={3} required value={reqDesc} onChange={(e) => setReqDesc(e.target.value)} placeholder="Describe your requirement and preferred delivery mode..." className="w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] p-3" />
              <div className="text-slate-500">Location: <strong>{selectedLocality}, Chennai</strong></div>
              <button type="submit" className="rounded-xl bg-[#BA9F71] px-5 py-2.5 font-extrabold text-[#14120E] cursor-pointer">Submit Request for Admin Review</button>
            </form>
            <div className="space-y-3">
              <h2 className="font-display text-base font-extrabold text-[#14120E]">Submitted Service Requests ({serviceRequests.length})</h2>
              {serviceRequests.map((r) => (
                <div key={r.id} className="rpm-card p-4">
                  <div className="flex justify-between font-bold">
                    <span className="font-mono text-[#80632F]">{r.requestCode}</span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">{r.status}</span>
                  </div>
                  <div className="font-bold text-[#14120E] mt-1">{r.title}</div>
                  <p className="text-slate-600 mt-0.5">{r.description}</p>
                  <div className="text-[10px] text-slate-400 mt-1">{r.locality}, {r.city} • {r.createdAt}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* O. ABOUT RPM & CONTACT US */}
        {page === 'about' && (
          <div className="rpm-enter space-y-6">
            <section className="rpm-hero-surface rounded-3xl p-6 sm:p-10 text-white shadow-[0_20px_50px_rgba(23,61,53,0.22)] border border-[#BA9F71]/25">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="max-w-2xl space-y-4">
                  <RpmLogo variant="dark" subtitle="SERVICES MARKETPLACE" size="md" />
                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold">About RPM ✨</h1>
                  <p className="text-sm text-[#E6D9BF]/90 leading-relaxed">{aboutInfo.heroSummary}</p>
                </div>
                <img
                  src="/images/rpm-verified-trust.jpg"
                  alt="RPM Verified Trust Badge"
                  className="h-36 w-36 rounded-2xl object-cover border-2 border-[#BA9F71] shadow-xl shrink-0"
                />
              </div>
            </section>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rpm-card p-6 space-y-4">
                <h2 className="font-display text-lg font-extrabold text-[#14120E]">Who We Are</h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{aboutInfo.description}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-xs font-bold text-[#14120E]">
                  {(aboutInfo.highlights || []).map((h) => (
                    <div key={h} className="rounded-xl bg-[#F5EEE2] border border-[#DDCDAF] px-3.5 py-2.5">✓ {h}</div>
                  ))}
                </div>
              </div>

              <div className="rpm-card p-6 space-y-3">
                <h2 className="font-display text-lg font-extrabold text-[#14120E]">Contact Details</h2>
                <div className="text-sm font-bold text-[#14120E]">{aboutInfo.companyName}</div>
                <div className="space-y-2 text-xs sm:text-sm text-slate-600 pt-1">
                  <div>📍 <strong>Office:</strong> {aboutInfo.address}</div>
                  <div>📞 <strong>Helpline:</strong> {aboutInfo.helpline}</div>
                  <div>📱 <strong>Support Desk:</strong> {aboutInfo.supportPhone}</div>
                  <div>✉️ <strong>Email:</strong> {aboutInfo.email}</div>
                  <div>🌐 <strong>Website:</strong> {aboutInfo.website}</div>
                  <div>🕒 <strong>Support Hours:</strong> {aboutInfo.supportHours}</div>
                </div>
                <div className="pt-3 flex flex-wrap gap-2">
                  <button onClick={() => setPage('support')} className="rounded-xl bg-[#BA9F71] px-4 py-2 text-xs font-extrabold text-[#14120E] cursor-pointer">
                    Open Help & Support
                  </button>
                  <button onClick={() => setPage('explore')} className="rounded-xl border border-[#DDCDAF] bg-[#F5EEE2] px-4 py-2 text-xs font-bold text-[#14120E] cursor-pointer">
                    Explore Verified Experts
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E9E0D0] bg-white py-5 text-center text-xs text-slate-500">
        <span>RPM — Verified Expertise & Services Marketplace • Synced Live with Customer App, Expertise App & Admin Panel</span>
        <span className="mx-2">•</span>
        <button onClick={() => setPage('about')} className="font-bold text-[#80632F] hover:underline cursor-pointer">
          About & Contact
        </button>
      </footer>

      {/* Modals */}
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={(u) => { setUser(u); showToast(`Signed in as ${u.name}`); }} defaultLocality={selectedLocality} />
      <BookingCheckoutModal
        service={user && getSavedSession()?.token ? checkoutService : null}
        user={user}
        locality={selectedLocality}
        onClose={() => setCheckoutService(null)}
        onCreated={() => { loadAllFromBackend(); setPage('bookings'); }}
      />
      <RescheduleModal booking={rescheduleBooking} user={user} onClose={() => setRescheduleBooking(null)} onRescheduled={() => { showToast('Booking rescheduled & notifications sent!'); loadAllFromBackend(); }} />
      <ExpertProfileModal
        expert={selectedExpert}
        services={services}
        reviews={reviews}
        isSaved={selectedExpert ? savedExperts.includes(selectedExpert.id) : false}
        isComparing={selectedExpert ? compareIds.includes(selectedExpert.id) : false}
        onClose={() => setSelectedExpert(null)}
        onToggleSave={toggleSaveExpert}
        onToggleCompare={toggleCompare}
        onBookService={(srv) => setCheckoutService(srv)}
      />

      {/* E. Service Details Modal */}
      <Modal open={!!selectedServiceDetail} onClose={() => setSelectedServiceDetail(null)} title={selectedServiceDetail?.name || ''} subtitle={selectedServiceDetail ? `${selectedServiceDetail.category} • ${selectedServiceDetail.providerName}` : ''}>
        {selectedServiceDetail && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">{selectedServiceDetail.description}</p>
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F7F3EC] border border-[#E9E0D0] p-3">
              <div><span className="text-slate-500">Price:</span> <strong className="text-[#14120E]">₹{selectedServiceDetail.customerPrice || selectedServiceDetail.providerPrice}</strong></div>
              <div><span className="text-slate-500">Duration:</span> <strong>{selectedServiceDetail.durationMins} mins</strong></div>
              <div><span className="text-slate-500">Booking Models:</span> <strong>{(selectedServiceDetail.bookingModels || []).join(', ')}</strong></div>
              <div><span className="text-slate-500">Delivery Modes:</span> <strong>{(selectedServiceDetail.deliveryModes || []).join(', ')}</strong></div>
              <div className="col-span-2"><span className="text-slate-500">Policy:</span> <strong>{selectedServiceDetail.cancellationPolicy}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedServiceDetail(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold cursor-pointer">Close</button>
              <button onClick={() => { const s = selectedServiceDetail; setSelectedServiceDetail(null); setCheckoutService(s); }} className="rounded-xl bg-[#BA9F71] px-5 py-2 font-extrabold text-[#14120E] cursor-pointer">Book Now</button>
            </div>
          </div>
        )}
      </Modal>

      {/* L. Review Modal */}
      <Modal open={!!reviewBooking} onClose={() => setReviewBooking(null)} title={`Review ${reviewBooking?.serviceName || ''}`} subtitle={reviewBooking?.providerName}>
        <form onSubmit={handleSubmitReview} className="space-y-3 text-xs">
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setReviewStars(n)} className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${reviewStars >= n ? 'bg-[#BA9F71] text-[#14120E]' : 'border border-slate-200'}`}>
                {n} ★
              </button>
            ))}
          </div>
          <textarea rows={3} required value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="Share your experience..." className="w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] p-3" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReviewBooking(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold cursor-pointer">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#BA9F71] px-5 py-2 font-extrabold text-[#14120E] cursor-pointer">Publish Review</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
