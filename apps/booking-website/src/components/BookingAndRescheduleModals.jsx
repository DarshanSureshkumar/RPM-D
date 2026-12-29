import React, { useState, useEffect } from 'react';
import {
  BadgeCheck,
  Calendar,
  Clock,
  MapPin,
  Star,
  CheckCircle2,
  Loader2,
  Bookmark,
  Scale,
  Trash2,
} from 'lucide-react';
import { Modal } from './Modal';
import { api } from '../services/apiClient';

/* 1. BOOKING & CHECKOUT MODAL (LIVE SLOTS + DOUBLE-BOOKING GUARD + PAYMENT BREAKDOWN) */
export function BookingCheckoutModal({ service, user, locality, onClose, onCreated }) {
  const [slotsData, setSlotsData] = useState(null);
  const [bookingModel, setBookingModel] = useState('Scheduled Appointment');
  const [deliveryMode, setDeliveryMode] = useState('Online');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [address, setAddress] = useState(`2nd Main Road, ${locality}, Chennai`);
  const [instructions, setInstructions] = useState('');
  const [coupon, setCoupon] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI (GPay / PhonePe)');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBk, setConfirmedBk] = useState(null);

  useEffect(() => {
    if (!service) return;
    setConfirmedBk(null);
    setError('');
    setBookingModel(service.bookingModels?.[0] || 'Scheduled Appointment');
    setDeliveryMode(service.deliveryModes?.[0] || 'Online');
    setSelectedTime('');
    api(`/api/v1/providers/${service.providerId}/slots?serviceId=${encodeURIComponent(service.id)}&durationMins=${service.durationMins || 45}`)
      .then((res) => {
        setSlotsData(res);
        const firstOpen = res.dates?.find((d) => !d.blocked) || res.dates?.[0];
        if (firstOpen) setSelectedDate(firstOpen.date);
      })
      .catch(() => setSlotsData(null));
  }, [service]);

  if (!service) return null;

  const isQuote = bookingModel === 'Quotation Request';
  const basePrice = Number(service.customerPrice || service.providerPrice) || 1500;
  const travelFee = deliveryMode === 'At Customer Location' ? (Number(service.travelCharge) || 150) : 0;
  const discount = coupon.trim().toUpperCase() === 'CHENNAI10' ? Math.min(300, Math.round(basePrice * 0.1)) : 0;
  const tax = isQuote ? 0 : Math.round((basePrice + travelFee - discount) * 0.05);
  const totalPayable = isQuote ? 0 : basePrice + travelFee - discount + tax;

  const activeDateObj = slotsData?.dates?.find((d) => d.date === selectedDate);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isQuote && (!selectedDate || !selectedTime)) {
      setError('Please select an available date and time slot.');
      return;
    }
    if (deliveryMode === 'At Customer Location' && !address.trim()) {
      setError('Please provide your service address.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const created = await api('/api/v1/bookings', {
        method: 'POST',
        body: JSON.stringify({
          customerName: user?.name || 'Web Customer',
          source: 'RPM Booking Website',
          customerLocality: locality,
          providerId: service.providerId,
          providerName: service.providerName,
          serviceId: service.id,
          serviceName: service.name,
          category: service.category,
          bookingModel,
          deliveryMode,
          date: isQuote ? (selectedDate || '12 Dec 2026') : selectedDate,
          time: isQuote ? 'TBD' : selectedTime,
          durationMins: service.durationMins || 45,
          timezone: slotsData?.timezone || 'Asia/Kolkata',
          locationOrMeeting: deliveryMode === 'Online' ? 'Secure RPM Video Room' : deliveryMode === 'At Customer Location' ? address.trim() : `${locality}, Chennai (Expert Office)`,
          instructions: instructions.trim(),
          totalAmount: isQuote ? basePrice : totalPayable,
        }),
      });
      setConfirmedBk(created);
      onCreated(created);
    } catch (err) {
      setError(err.message || 'Could not confirm booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={!!service} onClose={onClose} title={confirmedBk ? 'Booking Confirmed!' : `Book: ${service.name}`} subtitle={`${service.providerName} • ${service.category}`}>
      {confirmedBk ? (
        <div className="space-y-4 text-center py-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E6D9BF] text-[#80632F]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div>
            <div className="font-mono text-sm font-bold text-[#80632F]">{confirmedBk.bookingId}</div>
            <h3 className="font-display text-lg font-extrabold text-[#14120E] mt-1">{confirmedBk.serviceName}</h3>
            <p className="text-xs text-slate-600 mt-1">
              {confirmedBk.date} • {confirmedBk.time} • {confirmedBk.deliveryMode}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Booking Status: <strong>{confirmedBk.bookingStatus}</strong> • Payment: <strong>{confirmedBk.paymentStatus}</strong>
            </p>
          </div>
          <p className="text-xs text-slate-500">Synced live to the RPM Customer App, Expertise App, and Admin Panel.</p>
          <button onClick={onClose} className="rounded-xl bg-[#BA9F71] px-6 py-2.5 text-xs font-extrabold text-[#14120E] cursor-pointer">
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 font-semibold text-rose-700">{error}</div>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="font-bold text-[#14120E]">Booking Model</label>
              <select value={bookingModel} onChange={(e) => setBookingModel(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2">
                {(service.bookingModels || ['Scheduled Appointment']).map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="font-bold text-[#14120E]">Delivery Mode</label>
              <select value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2">
                {(service.deliveryModes || ['Online']).map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
          </div>

          {!isQuote && slotsData && (
            <>
              <div>
                <label className="font-bold text-[#14120E]">Select Date</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {slotsData.dates.map((d) => (
                    <button
                      key={d.date}
                      type="button"
                      disabled={d.blocked}
                      onClick={() => { setSelectedDate(d.date); setSelectedTime(''); }}
                      className={`rounded-full px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-40 ${selectedDate === d.date ? 'bg-[#14120E] text-white' : 'border border-[#DDCDAF] bg-white text-[#14120E]'}`}
                    >
                      {d.date}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-[#14120E]">Select Available Time Slot</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {(activeDateObj?.slots || []).map((s) => (
                    <button
                      key={s.time}
                      type="button"
                      disabled={!s.available}
                      onClick={() => setSelectedTime(s.time)}
                      className={`rounded-xl px-3 py-1.5 font-semibold cursor-pointer ${
                        selectedTime === s.time
                          ? 'bg-[#BA9F71] text-[#14120E]'
                          : !s.available
                            ? 'bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                            : 'border border-[#DDCDAF] bg-white text-[#14120E]'
                      }`}
                    >
                      {s.time} {s.booked ? '(Booked)' : ''}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {deliveryMode === 'At Customer Location' && (
            <div>
              <label className="font-bold text-[#14120E]">Your Service Address *</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2" />
            </div>
          )}

          <div>
            <label className="font-bold text-[#14120E]">{isQuote ? 'Describe Your Requirement *' : 'Notes / Instructions (Optional)'}</label>
            <textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Add details for the expert..." className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] p-2.5" />
          </div>

          {!isQuote && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="font-bold text-[#14120E]">Coupon Code (Try CHENNAI10)</label>
                <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="CHENNAI10" className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 uppercase" />
              </div>
              <div>
                <label className="font-bold text-[#14120E]">Payment Method</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2">
                  <option>UPI (GPay / PhonePe)</option>
                  <option>Credit / Debit Card</option>
                  <option>NetBanking</option>
                </select>
              </div>
            </div>
          )}

          {/* Price Breakdown */}
          <div className="rounded-xl border border-[#DDCDAF] bg-[#F5EEE2] p-3.5 space-y-1">
            <div className="flex justify-between"><span>Service Fee</span><strong>₹{basePrice.toLocaleString('en-IN')}</strong></div>
            {travelFee > 0 && <div className="flex justify-between"><span>Travel Charge</span><strong>₹{travelFee}</strong></div>}
            {discount > 0 && <div className="flex justify-between text-[#80632F]"><span>Coupon Discount (CHENNAI10)</span><strong>-₹{discount}</strong></div>}
            {!isQuote && <div className="flex justify-between"><span>GST & Platform Fee (5%)</span><strong>₹{tax}</strong></div>}
            <div className="flex justify-between border-t border-[#DDCDAF] pt-1.5 text-sm font-extrabold text-[#14120E]">
              <span>{isQuote ? 'Payable Now (Quote Request)' : 'Total Payable'}</span>
              <span>₹{totalPayable.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#BA9F71] py-3 text-sm font-extrabold text-[#14120E] hover:bg-[#80632F] cursor-pointer">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isQuote ? 'Submit Quotation Request' : `Confirm & Pay ₹${totalPayable.toLocaleString('en-IN')}`}
          </button>
        </form>
      )}
    </Modal>
  );
}

/* 2. EASY RESCHEDULE MODAL (REAL EXPERT SLOTS + CONCURRENCY PROTECTION) */
export function RescheduleModal({ booking, user, onClose, onRescheduled }) {
  const [slotsData, setSlotsData] = useState(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [reason, setReason] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!booking) return;
    setError('');
    setConfirmStep(false);
    setSelectedTime('');
    api(`/api/v1/providers/${booking.providerId}/slots?serviceId=${encodeURIComponent(booking.serviceId || '')}&durationMins=${booking.durationMins || 45}`)
      .then((res) => {
        setSlotsData(res);
        const firstOpen = res.dates?.find((d) => !d.blocked) || res.dates?.[0];
        if (firstOpen) setSelectedDate(firstOpen.date);
      })
      .catch((err) => setError(err.message));
  }, [booking]);

  if (!booking) return null;
  const activeDateObj = slotsData?.dates?.find((d) => d.date === selectedDate);

  const handleConfirm = async () => {
    setError('');
    setSubmitting(true);
    try {
      const updated = await api(`/api/v1/bookings/${booking.bookingId}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          newDate: selectedDate,
          newTime: selectedTime,
          reschedulingFee: slotsData?.standardRescheduleFee || 0,
          reason: reason.trim() || 'Rescheduled via RPM Website',
          actor: user?.name || booking.customerName,
        }),
      });
      onRescheduled(updated);
      onClose();
    } catch (err) {
      setError(err.message);
      setConfirmStep(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={!!booking} onClose={onClose} title={`Reschedule ${booking.bookingId}`} subtitle={`${booking.serviceName} • ${booking.providerName}`}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-[#DDCDAF] bg-[#F7F3EC] p-3">
          <div className="text-[10px] font-bold uppercase text-[#80632F]">Current Schedule</div>
          <div className="font-bold text-[#14120E]">{booking.date} at {booking.time}</div>
          {booking.originalDate && <div className="text-slate-500 mt-0.5">Original: {booking.originalDate} at {booking.originalTime}</div>}
        </div>
        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 font-semibold text-rose-700">{error}</div>}

        {!confirmStep ? (
          <>
            <div>
              <label className="font-bold text-[#14120E]">1. Select New Date</label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(slotsData?.dates || []).map((d) => (
                  <button key={d.date} disabled={d.blocked} onClick={() => { setSelectedDate(d.date); setSelectedTime(''); }} className={`rounded-full px-3 py-1.5 font-semibold cursor-pointer ${selectedDate === d.date ? 'bg-[#14120E] text-white' : 'border border-[#DDCDAF] bg-white text-[#14120E]'}`}>
                    {d.date}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="font-bold text-[#14120E]">2. Select Available Time Slot</label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(activeDateObj?.slots || []).map((s) => (
                  <button key={s.time} disabled={!s.available} onClick={() => setSelectedTime(s.time)} className={`rounded-xl px-3 py-1.5 font-semibold cursor-pointer ${selectedTime === s.time ? 'bg-[#BA9F71] text-[#14120E]' : !s.available ? 'bg-slate-100 text-slate-400 line-through' : 'border border-[#DDCDAF] bg-white text-[#14120E]'}`}>
                    {s.time} {s.booked ? '(Booked)' : ''}
                  </button>
                ))}
              </div>
            </div>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional reason for rescheduling..." className="w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2" />
            <div className="rounded-xl bg-[#F5EEE2] border border-[#DDCDAF] p-3">
              <strong>Policy:</strong> Rescheduling fee ₹{slotsData?.standardRescheduleFee || 0}. Updates existing booking record & notifies both you and the expert.
            </div>
            <button disabled={!selectedDate || !selectedTime} onClick={() => setConfirmStep(true)} className="w-full rounded-xl bg-[#BA9F71] py-2.5 font-extrabold text-[#14120E] disabled:opacity-40 cursor-pointer">
              Review & Confirm Reschedule
            </button>
          </>
        ) : (
          <div className="space-y-3 rounded-xl border border-[#DDCDAF] bg-white p-4">
            <div className="font-display text-sm font-bold text-[#14120E]">Confirm New Schedule</div>
            <p>Moving <strong>{booking.bookingId}</strong> from {booking.date} {booking.time} to <strong>{selectedDate} at {selectedTime}</strong>.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmStep(false)} className="flex-1 rounded-xl border border-slate-200 py-2 font-semibold cursor-pointer">Back</button>
              <button onClick={handleConfirm} disabled={submitting} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#BA9F71] py-2 font-extrabold text-[#14120E] cursor-pointer">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />} Confirm Reschedule
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* 3. EXPERT PROFILE MODAL */
export function ExpertProfileModal({ expert, services, reviews, isSaved, isComparing, onClose, onToggleSave, onToggleCompare, onBookService }) {
  if (!expert) return null;
  const expertServices = services.filter((s) => s.providerId === expert.id);
  const expertReviews = reviews.filter((r) => r.providerId === expert.id && r.status !== 'Hidden');
  const hasPhoto = Boolean(expert.profilePhotoUrl && !expert.profilePhotoUrl.startsWith('data:image/svg'));

  return (
    <Modal open={!!expert} onClose={onClose} title={expert.name} subtitle={`${expert.title} • ${expert.category}`}>
      <div className="space-y-4 text-xs">
        <div className="flex items-start gap-4 rounded-xl border border-[#DDCDAF] bg-[#F5EEE2]/70 p-4">
          {hasPhoto ? (
            <img src={expert.profilePhotoUrl} alt={expert.name} className="h-16 w-16 rounded-2xl border-2 border-[#BA9F71] object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#14120E] font-display text-lg font-extrabold text-[#BA9F71]">
              {expert.initials || expert.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 font-display text-base font-bold text-[#14120E]">
              {expert.name} <BadgeCheck className="h-4 w-4 text-[#BA9F71]" />
            </div>
            <div className="font-semibold text-[#80632F]">{expert.qualifications}</div>
            <div className="flex flex-wrap gap-3 text-slate-600">
              <span className="inline-flex items-center gap-1 font-bold text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-400" /> {expert.rating} ({expert.reviewsCount})</span>
              <span>{expert.experienceYears} yrs experience</span>
              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-[#80632F]" /> {(expert.serviceableLocalities || ['Chennai']).join(', ')}</span>
            </div>
          </div>
        </div>

        <p className="text-slate-700 leading-relaxed">{expert.bio}</p>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => onToggleSave(expert.id)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDCDAF] bg-white px-3.5 py-2 font-bold text-[#14120E] cursor-pointer">
            <Bookmark className="h-3.5 w-3.5" /> {isSaved ? 'Saved ✓' : 'Save Expert'}
          </button>
          <button onClick={() => onToggleCompare(expert.id)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDCDAF] bg-white px-3.5 py-2 font-bold text-[#14120E] cursor-pointer">
            <Scale className="h-3.5 w-3.5" /> {isComparing ? 'Comparing ✓' : '+ Compare Expert'}
          </button>
        </div>

        <div className="space-y-2">
          <h4 className="font-display text-sm font-bold text-[#14120E]">Published Services ({expertServices.length})</h4>
          {expertServices.length === 0 ? (
            <p className="text-slate-500">No published services listed yet.</p>
          ) : (
            expertServices.map((srv) => (
              <div key={srv.id} className="flex items-center justify-between rounded-xl border border-[#E9E0D0] bg-white p-3">
                <div>
                  <div className="font-bold text-[#14120E]">{srv.name}</div>
                  <div className="text-[11px] text-slate-500">{srv.durationMins} mins • {(srv.deliveryModes || []).join(' / ')}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-display text-sm font-extrabold text-[#14120E]">₹{srv.customerPrice || srv.providerPrice}</span>
                  <button onClick={() => { onClose(); onBookService(srv); }} className="rounded-lg bg-[#BA9F71] px-3 py-1.5 font-extrabold text-[#14120E] cursor-pointer">
                    Book Now
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2">
          <h4 className="font-display text-sm font-bold text-[#14120E]">Verified Customer Reviews ({expertReviews.length})</h4>
          {expertReviews.length === 0 ? (
            <p className="text-slate-500">No reviews yet.</p>
          ) : (
            expertReviews.map((r) => (
              <div key={r.id} className="rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] p-3">
                <div className="flex justify-between font-bold">
                  <span>{r.customerName}</span>
                  <span className="text-amber-600">★ {r.rating}</span>
                </div>
                <p className="mt-1 text-slate-600">"{r.comment}"</p>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
