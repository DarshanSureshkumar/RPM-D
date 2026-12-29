import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme';
import { AppIcon } from './AppIcon';
import { apiFetch } from '../services/apiClient';
import {
  BookingModel,
  DeliveryMode,
  ServiceOffering,
  SavedAddress,
  CustomerBooking,
} from '../types/marketplace';
import { VALID_COUPONS } from '../data/marketplaceData';

export interface SavedRecipient {
  id: string;
  name: string;
  relation: string;
  phone: string;
}

interface Props {
  service: ServiceOffering | null;
  addresses: SavedAddress[];
  recipients?: SavedRecipient[];
  existingBookings: CustomerBooking[];
  onClose: () => void;
  onCreated: (booking: CustomerBooking) => Promise<void> | void;
}

interface LiveSlotItem {
  time: string;
  endTime?: string;
  available: boolean;
  booked?: boolean;
  reason?: string;
}

interface LiveSlotsPayload {
  timezone: string;
  workingDays: string;
  hours: string;
  serviceDurationMins: number;
  temporarilyUnavailable?: boolean;
  dates: Array<{
    date: string;
    blocked: boolean;
    blockedReason?: string;
    slots: LiveSlotItem[];
  }>;
}

export function BookingCheckoutModal({
  service,
  addresses,
  recipients = [],
  existingBookings,
  onClose,
  onCreated,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1); // 1: Model/Mode/Slot, 2: Checkout & Payment, 3: Confirmed
  const [bookingForId, setBookingForId] = useState<string>('self');
  const [bookingModel, setBookingModel] = useState<BookingModel>('Scheduled Appointment');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Online');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [selectedAddrId, setSelectedAddrId] = useState(addresses[0]?.id || '');
  const [requirementText, setRequirementText] = useState('');
  const [recurringFreq, setRecurringFreq] = useState('Weekly (4 sessions)');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'NetBanking' | 'Wallet'>('UPI');
  const [paymentError, setPaymentError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [liveSlots, setLiveSlots] = useState<LiveSlotsPayload | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [createdBooking, setCreatedBooking] = useState<CustomerBooking | null>(null);

  useEffect(() => {
    if (!service) return;
    let active = true;
    setStep(1);
    setBookingForId('self');
    setBookingModel(service.bookingModels[0] || 'Scheduled Appointment');
    setDeliveryMode(service.deliveryModes[0] || 'Online');
    setSelectedDate('');
    setSelectedSlot('');
    setSelectedAddrId(addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || '');
    setRequirementText('');
    setCouponInput('');
    setAppliedCoupon(null);
    setPaymentError('');
    setCreatedBooking(null);
    setSlotsLoading(true);

    apiFetch<LiveSlotsPayload>(
      `/api/v1/providers/${service.expertId}/slots?serviceId=${encodeURIComponent(service.id)}&durationMins=${service.durationMins || 45}`
    )
      .then((res) => {
        if (!active || !res?.dates) return;
        setLiveSlots(res);
        const firstOpenDate = res.dates.find((d) => !d.blocked && d.slots.some((s) => s.available)) || res.dates[0];
        if (firstOpenDate) {
          setSelectedDate(firstOpenDate.date);
          const firstOpenSlot = firstOpenDate.slots.find((s) => s.available);
          setSelectedSlot(firstOpenSlot ? firstOpenSlot.time : '');
        }
      })
      .catch(() => {
        if (!active) return;
        setLiveSlots(null);
        setSelectedDate(service.availableDates[0] || '11 Dec 2026');
        setSelectedSlot(service.availableSlots[0] || '10:00 AM');
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [service, addresses]);

  if (!service) return null;

  const isQuote = bookingModel === 'Quotation Request';
  const chosenAddr = addresses.find((a) => a.id === selectedAddrId) || addresses[0];
  const addressCovered =
    deliveryMode !== 'At Customer Location' ||
    (chosenAddr && service.locations.includes(chosenAddr.locality));

  const travelFee = deliveryMode === 'At Customer Location' ? service.travelCharge : 0;
  const platformFee = 40;
  const subtotal = service.price + travelFee + platformFee;
  const couponObj = appliedCoupon ? VALID_COUPONS[appliedCoupon] : null;
  const discount = couponObj
    ? Math.min(couponObj.maxDiscount, Math.round((service.price * couponObj.discountPct) / 100))
    : 0;
  const totalPayable = Math.max(0, subtotal - discount);

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (VALID_COUPONS[code]) {
      setAppliedCoupon(code);
      Alert.alert('Coupon Applied', `${code}: ${VALID_COUPONS[code].label}`);
    } else {
      Alert.alert('Invalid Coupon', 'Try CHENNAI10 or FIRSTBOOK.');
    }
  };

  const handleProceedStep1 = () => {
    if (!addressCovered) {
      Alert.alert(
        'Outside Serviceable Area',
        `This provider covers ${service.locations.join(', ')}. Choose Online, At Provider Location, or a covered Chennai address.`
      );
      return;
    }
    if (isQuote && requirementText.trim().length < 10) {
      Alert.alert('Describe Requirement', 'Please enter at least 10 characters describing your requirement for a quote.');
      return;
    }
    // Live availability & slot check
    if (!isQuote && bookingModel !== 'Instant Request') {
      if (!selectedDate || !selectedSlot) {
        Alert.alert('Select Valid Slot', 'Please select an available date and open time slot.');
        return;
      }
      const activeDay = liveSlots?.dates.find((d) => d.date === selectedDate);
      if (activeDay?.blocked) {
        Alert.alert('Date Unavailable', `${selectedDate} is unavailable (${activeDay.blockedReason || 'Blocked'}).`);
        return;
      }
      const chosenSlotObj = activeDay?.slots.find((s) => s.time === selectedSlot);
      if (chosenSlotObj && !chosenSlotObj.available) {
        Alert.alert('Slot Unavailable', chosenSlotObj.reason || 'This time slot is already booked.');
        return;
      }
    }
    setStep(2);
  };

  const handleFinalize = async (simulateFail = false) => {
    setPaymentError('');
    if (!isQuote && simulateFail) {
      setPaymentError('Simulated gateway failure. No duplicate charge occurred. You may retry safely.');
      return;
    }

    const bookingId = isQuote
      ? `RDS-QT-${Math.floor(4020 + Math.random() * 900)}`
      : `RDS-BK-${Math.floor(9120 + Math.random() * 850)}`;

    const locationOrMeeting =
      deliveryMode === 'Online'
        ? `Online Video Room #${bookingId}`
        : deliveryMode === 'At Provider Location'
          ? `${service.expertName} Registered Chennai Office`
          : `${chosenAddr?.line1}, ${chosenAddr?.locality}, Chennai ${chosenAddr?.pincode}`;

    const trimmedNotes = requirementText.trim();
    const combinedRequirement = isQuote
      ? trimmedNotes
      : bookingModel === 'Recurring Booking'
        ? (trimmedNotes ? `${recurringFreq} — ${trimmedNotes}` : recurringFreq)
        : (trimmedNotes || undefined);

    const newBooking: CustomerBooking = {
      id: `bk-${Date.now()}`,
      bookingId,
      serviceId: service.id,
      serviceName: service.name,
      category: service.category,
      expertId: service.expertId,
      expertName: service.expertName,
      bookingModel,
      deliveryMode,
      date: selectedDate || '11 Dec 2026',
      time: isQuote ? 'TBD after quote acceptance' : bookingModel === 'Instant Request' ? 'Immediate (Within 30m)' : selectedSlot,
      durationMins: service.durationMins,
      locationOrMeeting,
      requirementText: combinedRequirement,
      quotationStatus: isQuote ? 'Requirement Submitted' : undefined,
      totalAmount: isQuote ? service.price : totalPayable,
      paymentMethod: isQuote ? undefined : paymentMethod,
      txnRef: isQuote ? undefined : `TXN-CHN-${Math.floor(520 + Math.random() * 450)}`,
      paymentStatus: isQuote ? 'Unpaid' : 'Collected',
      bookingStatus: isQuote ? 'Requested' : bookingModel === 'Instant Request' ? 'Awaiting Provider Response' : 'Confirmed',
      cancellationPolicy: service.cancellationPolicy,
      statusHistory: [
        {
          date: 'Just now',
          status: isQuote ? 'Requested (Quotation)' : 'Confirmed',
          note: isQuote
            ? 'Requirement sent to provider. Not a confirmed booking until quote is accepted.'
            : `Paid ₹${totalPayable} via ${paymentMethod}.`,
        },
      ],
    };

    setSubmitting(true);
    try {
      await onCreated(newBooking);
      setCreatedBooking(newBooking);
      setStep(3);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Selected slot is no longer available. Please choose another slot.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={!!service}
      animationType="slide"
      transparent
      onRequestClose={() => {
        if (step === 2) {
          setStep(1);
        } else {
          onClose();
        }
      }}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>
                {step === 3 ? (isQuote ? 'Quotation Request Sent' : 'Booking Confirmed') : service.name}
              </Text>
              <Text style={styles.sheetSub}>
                {service.expertName} • {service.category}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
            {/* STEP 1: BOOKING MODEL, DELIVERY MODE & SCHEDULE/REQUIREMENT */}
            {step === 1 && (
              <>
                <Text style={styles.label}>1. Select Booking Model</Text>
                <View style={styles.wrap}>
                  {service.bookingModels.map((m) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setBookingModel(m)}
                      style={[styles.chip, bookingModel === m && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, bookingModel === m && styles.chipTextActive]}>{m}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>2. Select Delivery Mode</Text>
                <View style={styles.wrap}>
                  {service.deliveryModes.map((dm) => (
                    <TouchableOpacity
                      key={dm}
                      onPress={() => setDeliveryMode(dm)}
                      style={[styles.chip, deliveryMode === dm && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, deliveryMode === dm && styles.chipTextActive]}>{dm}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {deliveryMode === 'At Customer Location' && (
                  <View style={styles.box}>
                    <Text style={styles.boxTitle}>Select Chennai Address (Coverage Checked)</Text>
                    {addresses.map((a) => {
                      const covered = service.locations.includes(a.locality);
                      return (
                        <TouchableOpacity
                          key={a.id}
                          onPress={() => setSelectedAddrId(a.id)}
                          style={[styles.addrRow, selectedAddrId === a.id && styles.addrRowActive]}
                        >
                          <Text style={styles.addrTitle}>
                            {a.label}: {a.locality} ({a.pincode})
                          </Text>
                          <Text style={{ fontSize: 11, color: covered ? COLORS.brandPrimary : COLORS.redText }}>
                            {covered ? `✓ Serviceable (+₹${service.travelCharge} travel)` : '✕ Outside provider area'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                {!isQuote && (
                  <>
                    {bookingModel === 'Recurring Booking' && (
                      <>
                        <Text style={styles.label}>Recurring Schedule</Text>
                        <View style={styles.wrap}>
                          {['Weekly (4 sessions)', 'Bi-weekly (4 sessions)'].map((f) => (
                            <TouchableOpacity
                              key={f}
                              onPress={() => setRecurringFreq(f)}
                              style={[styles.chip, recurringFreq === f && styles.chipActive]}
                            >
                              <Text style={[styles.chipText, recurringFreq === f && styles.chipTextActive]}>{f}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </>
                    )}

                    <Text style={styles.label}>
                      3. Select Date {liveSlots ? `(${liveSlots.timezone} • ${liveSlots.serviceDurationMins}m)` : ''}
                    </Text>
                    {slotsLoading ? (
                      <Text style={styles.meta}>Loading live availability...</Text>
                    ) : (
                      <View style={styles.wrap}>
                        {(liveSlots?.dates || service.availableDates.map((d) => ({ date: d, blocked: false, blockedReason: '', slots: [] }))).map((dayObj) => (
                          <TouchableOpacity
                            key={dayObj.date}
                            disabled={dayObj.blocked}
                            onPress={() => {
                              setSelectedDate(dayObj.date);
                              const firstOpen = dayObj.slots.find((s) => s.available);
                              setSelectedSlot(firstOpen ? firstOpen.time : '');
                            }}
                            style={[
                              styles.chip,
                              selectedDate === dayObj.date && styles.chipActive,
                              dayObj.blocked && { opacity: 0.45 },
                            ]}
                          >
                            <Text style={[styles.chipText, selectedDate === dayObj.date && styles.chipTextActive]}>
                              {dayObj.date}{dayObj.blocked ? ` (${dayObj.blockedReason || 'Unavailable'})` : ''}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    {bookingModel !== 'Instant Request' && (
                      <>
                        <Text style={styles.label}>4. Select Valid Time Slot</Text>
                        <View style={styles.wrap}>
                          {(() => {
                            const activeDay = liveSlots?.dates.find((d) => d.date === selectedDate);
                            const slotList: LiveSlotItem[] = activeDay
                              ? activeDay.slots
                              : service.availableSlots.map((t) => ({ time: t, available: true }));
                            if (slotList.length === 0) {
                              return <Text style={styles.meta}>No valid slots available on this date.</Text>;
                            }
                            return slotList.map((s) => (
                              <TouchableOpacity
                                key={s.time}
                                disabled={!s.available}
                                onPress={() => setSelectedSlot(s.time)}
                                style={[
                                  styles.chip,
                                  selectedSlot === s.time && s.available && styles.chipActive,
                                  !s.available && { opacity: 0.4 },
                                ]}
                              >
                                <Text style={[styles.chipText, selectedSlot === s.time && s.available && styles.chipTextActive]}>
                                  {s.time}{s.booked ? ' (Booked)' : !s.available ? ' (Closed)' : ''}
                                </Text>
                              </TouchableOpacity>
                            ));
                          })()}
                        </View>
                      </>
                    )}
                  </>
                )}

                <Text style={styles.label}>
                  {isQuote
                    ? '3. Describe Your Requirement * (Quotation Request)'
                    : 'Comments / Notes for the Expert (Optional)'}
                </Text>
                <Text style={styles.helperText}>
                  {isQuote
                    ? 'Share scope, documents, or timeline so the expert can prepare an accurate quote.'
                    : 'Tell the expert what you need help with, key questions, or documents you plan to share.'}
                </Text>
                <TextInput
                  multiline
                  numberOfLines={4}
                  maxLength={500}
                  value={requirementText}
                  onChangeText={setRequirementText}
                  placeholder={
                    isQuote
                      ? 'Describe scope, documents, or timeline so the expert can send a quote...'
                      : 'e.g., Need review of a 2BHK residential sale deed in Adyar, bringing parent deed & EC copy...'
                  }
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.commentInput}
                />
                <Text style={styles.charCount}>{requirementText.length}/500</Text>

                <Text style={styles.label}>Booking For</Text>
                <View style={styles.wrap}>
                  <TouchableOpacity
                    onPress={() => setBookingForId('self')}
                    style={[styles.chip, bookingForId === 'self' && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, bookingForId === 'self' && styles.chipTextActive]}>Myself</Text>
                  </TouchableOpacity>
                  {recipients.map((r) => (
                    <TouchableOpacity
                      key={r.id}
                      onPress={() => setBookingForId(r.id)}
                      style={[styles.chip, bookingForId === r.id && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, bookingForId === r.id && styles.chipTextActive]}>
                        {r.name} ({r.relation})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity style={styles.primaryBtn} onPress={handleProceedStep1}>
                  <Text style={styles.primaryBtnText}>
                    {isQuote ? 'Review Quotation Request' : 'Continue to Checkout'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* STEP 2: CHECKOUT & PAYMENTS */}
            {step === 2 && (
              <>
                <View style={styles.box}>
                  <Text style={styles.boxTitle}>Booking Summary</Text>
                  <Text style={styles.meta}>Model: {bookingModel} • Delivery: {deliveryMode}</Text>
                  <Text style={styles.meta}>Schedule: {selectedDate} • {isQuote ? 'Pending Quote' : selectedSlot}</Text>
                  <Text style={styles.meta}>Policy: {service.cancellationPolicy}</Text>
                  {requirementText.trim() ? (
                    <View style={styles.notePreviewBox}>
                      <Text style={styles.notePreviewLabel}>Your Comments for the Expert</Text>
                      <Text style={styles.notePreviewText}>{requirementText.trim()}</Text>
                    </View>
                  ) : null}
                </View>

                {!isQuote && (
                  <>
                    <Text style={styles.label}>Tap to Apply Offer</Text>
                    <View style={[styles.wrap, { marginBottom: 8 }]}>
                      {Object.entries(VALID_COUPONS).map(([code, meta]) => {
                        const active = appliedCoupon === code;
                        return (
                          <TouchableOpacity
                            key={code}
                            onPress={() => {
                              setCouponInput(code);
                              setAppliedCoupon(code);
                            }}
                            style={[styles.chip, active && styles.chipActive, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
                          >
                            <AppIcon name={active ? 'check' : 'tag'} size={14} color={active ? COLORS.white : COLORS.black} />
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {code} ({meta.discountPct}% off)
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <View style={styles.couponRow}>
                      <TextInput
                        value={couponInput}
                        onChangeText={setCouponInput}
                        placeholder="Promo coupon (CHENNAI10)"
                        style={[styles.input, { flex: 1 }]}
                      />
                      <TouchableOpacity style={styles.applyBtn} onPress={handleApplyCoupon}>
                        <Text style={styles.applyBtnText}>Apply</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.box}>
                      <Text style={styles.boxTitle}>Price Breakdown</Text>
                      <View style={styles.priceRow}><Text style={styles.meta}>Service Fee ({service.pricingModel})</Text><Text style={styles.priceVal}>₹{service.price}</Text></View>
                      {travelFee > 0 && <View style={styles.priceRow}><Text style={styles.meta}>Travel Charge</Text><Text style={styles.priceVal}>₹{travelFee}</Text></View>}
                      <View style={styles.priceRow}><Text style={styles.meta}>Platform & Convenience Fee</Text><Text style={styles.priceVal}>₹{platformFee}</Text></View>
                      {discount > 0 && <View style={styles.priceRow}><Text style={[styles.meta, { color: COLORS.brandPrimary }]}>Coupon ({appliedCoupon})</Text><Text style={[styles.priceVal, { color: COLORS.brandPrimary }]}>-₹{discount}</Text></View>}
                      <View style={[styles.priceRow, styles.totalRow]}>
                        <Text style={styles.totalLbl}>Total Payable</Text>
                        <Text style={styles.totalVal}>₹{totalPayable}</Text>
                      </View>
                    </View>

                    <Text style={styles.label}>Payment Method (Gateway Test Mode)</Text>
                    <View style={styles.wrap}>
                      {(['UPI', 'Card', 'NetBanking', 'Wallet'] as const).map((pm) => (
                        <TouchableOpacity
                          key={pm}
                          onPress={() => setPaymentMethod(pm)}
                          style={[styles.chip, paymentMethod === pm && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, paymentMethod === pm && styles.chipTextActive]}>{pm}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {paymentError ? (
                      <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{paymentError}</Text>
                      </View>
                    ) : null}
                  </>
                )}

                <View style={styles.btnRow}>
                  <TouchableOpacity style={styles.secondaryBtn} onPress={() => setStep(1)}>
                    <Text style={styles.secondaryBtnText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 2, marginTop: 0 }, submitting && { opacity: 0.6 }]}
                    disabled={submitting}
                    onPress={() => handleFinalize(false)}
                  >
                    <Text style={styles.primaryBtnText}>
                      {submitting
                        ? 'Verifying Availability...'
                        : isQuote
                          ? 'Submit Quotation Request'
                          : `Pay ₹${totalPayable} & Confirm`}
                    </Text>
                  </TouchableOpacity>
                </View>

                {!isQuote && (
                  <TouchableOpacity onPress={() => handleFinalize(true)} style={{ marginTop: 10 }}>
                    <Text style={{ textAlign: 'center', fontSize: 11, color: COLORS.textMuted }}>
                      Test Payment Failure & Retry Flow
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {/* STEP 3: CONFIRMATION & RECEIPT */}
            {step === 3 && createdBooking && (
              <View style={{ alignItems: 'center', paddingVertical: 10 }}>
                <View style={styles.successCircle}>
                  <AppIcon name="check" size={24} color={COLORS.black} />
                </View>
                <Text style={styles.confirmTitle}>
                  {isQuote ? 'Quotation Request Submitted' : 'Booking Confirmed!'}
                </Text>
                <Text style={styles.confirmSub}>
                  Reference: {createdBooking.bookingId}
                  {createdBooking.txnRef ? ` • Receipt: ${createdBooking.txnRef}` : ''}
                </Text>
                <View style={[styles.box, { width: '100%', marginTop: 14 }]}>
                  <Text style={styles.meta}>Booking Status: {createdBooking.bookingStatus}</Text>
                  <Text style={styles.meta}>Payment Status: {createdBooking.paymentStatus}</Text>
                  <Text style={styles.meta}>Location/Link: {createdBooking.locationOrMeeting}</Text>
                  {createdBooking.requirementText ? (
                    <View style={styles.notePreviewBox}>
                      <Text style={styles.notePreviewLabel}>Shared with Expert</Text>
                      <Text style={styles.notePreviewText}>{createdBooking.requirementText}</Text>
                    </View>
                  ) : null}
                </View>
                <TouchableOpacity style={[styles.primaryBtn, { width: '100%' }]} onPress={onClose}>
                  <Text style={styles.primaryBtnText}>View in My Bookings</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: COLORS.scrim, justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: RADIUS.dialog, borderTopRightRadius: RADIUS.dialog, maxHeight: '90%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  sheetTitle: { fontFamily: FONTS.extrabold, fontSize: 20, color: COLORS.black },
  sheetSub: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn: { minWidth: 40, minHeight: 40, borderRadius: 20, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.black },
  sheetBody: { padding: 24, paddingBottom: 32 },
  label: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.black, marginTop: 12, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: RADIUS.pill, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', backgroundColor: COLORS.surface },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontFamily: FONTS.semibold, fontSize: 12, color: COLORS.black },
  chipTextActive: { fontFamily: FONTS.bold, color: COLORS.white },
  box: { backgroundColor: COLORS.surface, borderRadius: RADIUS.listItem, padding: 14, marginTop: 12 },
  boxTitle: { fontFamily: FONTS.extrabold, fontSize: 13, color: COLORS.black, marginBottom: 6 },
  meta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  addrRow: { padding: 12, borderRadius: RADIUS.listItem, backgroundColor: COLORS.surface, marginTop: 6 },
  addrRowActive: { backgroundColor: COLORS.accent },
  addrTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.black },
  input: { height: 52, borderWidth: 2, borderColor: 'transparent', borderRadius: RADIUS.input, paddingHorizontal: 16, fontFamily: FONTS.medium, fontSize: 14, backgroundColor: COLORS.surface, color: COLORS.black },
  helperText: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.textSecondary, marginBottom: 6, marginTop: -2, lineHeight: 16 },
  commentInput: { minHeight: 96, borderWidth: 1.5, borderColor: COLORS.border, borderRadius: RADIUS.input, paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONTS.medium, fontSize: 13, backgroundColor: COLORS.surface, color: COLORS.black, textAlignVertical: 'top' },
  charCount: { fontFamily: FONTS.medium, fontSize: 10, color: COLORS.textMuted, textAlign: 'right', marginTop: 4 },
  notePreviewBox: { marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  notePreviewLabel: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.primary, marginBottom: 2 },
  notePreviewText: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.black, lineHeight: 17 },
  couponRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  applyBtn: { backgroundColor: COLORS.black, borderRadius: RADIUS.pill, paddingHorizontal: 18, height: 52, justifyContent: 'center' },
  applyBtnText: { fontFamily: FONTS.bold, color: COLORS.accent, fontSize: 13 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  priceVal: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.black },
  totalRow: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 8, marginTop: 8 },
  totalLbl: { fontFamily: FONTS.extrabold, fontSize: 14, color: COLORS.black },
  totalVal: { fontFamily: FONTS.extrabold, fontSize: 16, color: COLORS.primary },
  errorBox: { backgroundColor: COLORS.redBg, padding: 12, borderRadius: RADIUS.listItem, marginTop: 10 },
  errorText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.destructive },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 18 },
  primaryBtn: { height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  primaryBtnText: { fontFamily: FONTS.bold, color: COLORS.white, fontSize: 14 },
  secondaryBtn: { flex: 1, height: 52, backgroundColor: COLORS.surface, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { fontFamily: FONTS.bold, color: COLORS.black, fontSize: 14 },
  successCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  confirmTitle: { fontFamily: FONTS.extrabold, fontSize: 20, color: COLORS.black },
  confirmSub: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primary, marginTop: 4 },
});
