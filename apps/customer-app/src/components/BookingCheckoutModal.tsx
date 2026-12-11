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
import { COLORS } from '../theme';
import {
  BookingModel,
  DeliveryMode,
  ServiceOffering,
  SavedAddress,
  CustomerBooking,
} from '../types/marketplace';
import { VALID_COUPONS } from '../data/marketplaceData';

interface Props {
  service: ServiceOffering | null;
  addresses: SavedAddress[];
  existingBookings: CustomerBooking[];
  onClose: () => void;
  onCreated: (booking: CustomerBooking) => void;
}

export function BookingCheckoutModal({
  service,
  addresses,
  existingBookings,
  onClose,
  onCreated,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1); // 1: Model/Mode/Slot, 2: Checkout & Payment, 3: Confirmed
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
  const [createdBooking, setCreatedBooking] = useState<CustomerBooking | null>(null);

  useEffect(() => {
    if (!service) return;
    setStep(1);
    setBookingModel(service.bookingModels[0] || 'Scheduled Appointment');
    setDeliveryMode(service.deliveryModes[0] || 'Online');
    setSelectedDate(service.availableDates[0] || '10 Dec 2026');
    setSelectedSlot(service.availableSlots[0] || '10:30 AM');
    setSelectedAddrId(addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || '');
    setRequirementText('');
    setCouponInput('');
    setAppliedCoupon(null);
    setPaymentError('');
    setCreatedBooking(null);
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
    // Concurrency / double-booking guard
    if (!isQuote) {
      const conflict = existingBookings.some(
        (b) =>
          b.expertId === service.expertId &&
          b.date === selectedDate &&
          b.time === selectedSlot &&
          ['Confirmed', 'In Progress'].includes(b.bookingStatus)
      );
      if (conflict) {
        Alert.alert('Slot Unavailable', 'This time slot is already booked. Please pick another slot.');
        return;
      }
    }
    setStep(2);
  };

  const handleFinalize = (simulateFail = false) => {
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
      date: selectedDate,
      time: isQuote ? 'TBD after quote acceptance' : bookingModel === 'Instant Request' ? 'Immediate (Within 30m)' : selectedSlot,
      durationMins: service.durationMins,
      locationOrMeeting,
      requirementText: isQuote ? requirementText.trim() : bookingModel === 'Recurring Booking' ? recurringFreq : undefined,
      quotationStatus: isQuote ? 'Requirement Submitted' : undefined,
      totalAmount: isQuote ? service.price : totalPayable,
      paymentMethod: isQuote ? undefined : paymentMethod,
      txnRef: isQuote ? undefined : `TXN-CHN-${Math.floor(520 + Math.random() * 450)}`,
      paymentStatus: isQuote ? 'Unpaid' : 'Collected',
      bookingStatus: isQuote ? 'Requested' : bookingModel === 'Instant Request' ? 'Awaiting Provider Response' : 'Confirmed',
      cancellationPolicy: service.cancellationPolicy,
      statusHistory: [
        {
          date: '09 Dec 2026, Just now',
          status: isQuote ? 'Requested (Quotation)' : 'Confirmed',
          note: isQuote
            ? 'Requirement sent to provider. Not a confirmed booking until quote is accepted.'
            : `Paid ₹${totalPayable} via ${paymentMethod}.`,
        },
      ],
    };

    onCreated(newBooking);
    setCreatedBooking(newBooking);
    setStep(3);
  };

  return (
    <Modal visible={!!service} animationType="slide" transparent>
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

                {isQuote ? (
                  <>
                    <Text style={styles.label}>3. Describe Your Requirement (Quotation Request)</Text>
                    <TextInput
                      multiline
                      numberOfLines={4}
                      value={requirementText}
                      onChangeText={setRequirementText}
                      placeholder="Describe scope, documents, or timeline so the expert can send a quote..."
                      style={[styles.input, { height: 90, textAlignVertical: 'top' }]}
                    />
                  </>
                ) : (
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

                    <Text style={styles.label}>3. Select Date</Text>
                    <View style={styles.wrap}>
                      {service.availableDates.map((d) => (
                        <TouchableOpacity
                          key={d}
                          onPress={() => setSelectedDate(d)}
                          style={[styles.chip, selectedDate === d && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, selectedDate === d && styles.chipTextActive]}>{d}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {bookingModel !== 'Instant Request' && (
                      <>
                        <Text style={styles.label}>4. Select Time Slot</Text>
                        <View style={styles.wrap}>
                          {service.availableSlots.map((s) => (
                            <TouchableOpacity
                              key={s}
                              onPress={() => setSelectedSlot(s)}
                              style={[styles.chip, selectedSlot === s && styles.chipActive]}
                            >
                              <Text style={[styles.chipText, selectedSlot === s && styles.chipTextActive]}>{s}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </>
                    )}
                  </>
                )}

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
                </View>

                {!isQuote && (
                  <>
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
                  <TouchableOpacity style={[styles.primaryBtn, { flex: 2, marginTop: 0 }]} onPress={() => handleFinalize(false)}>
                    <Text style={styles.primaryBtnText}>
                      {isQuote ? 'Submit Quotation Request' : `Pay ₹${totalPayable} & Confirm`}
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
                  <Text style={{ color: COLORS.white, fontSize: 22, fontWeight: '800' }}>✓</Text>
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
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '90%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  sheetSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn: { padding: 6 },
  closeText: { fontSize: 16, color: COLORS.textMuted, fontWeight: '700' },
  sheetBody: { padding: 16, paddingBottom: 32 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginTop: 12, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: COLORS.surfaceBg },
  chipActive: { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.white },
  box: { backgroundColor: COLORS.surfaceBg, borderRadius: 14, padding: 12, marginTop: 12, borderWidth: 1, borderColor: COLORS.border },
  boxTitle: { fontSize: 12, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  addrRow: { padding: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, marginTop: 6 },
  addrRowActive: { borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintBg },
  addrTitle: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, backgroundColor: COLORS.surfaceBg },
  couponRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  applyBtn: { backgroundColor: COLORS.brandSecondary, borderRadius: 11, paddingHorizontal: 16, justifyContent: 'center' },
  applyBtnText: { color: COLORS.white, fontSize: 12, fontWeight: '700' },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  priceVal: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  totalRow: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 8, marginTop: 8 },
  totalLbl: { fontSize: 14, fontWeight: '800', color: COLORS.brandDark },
  totalVal: { fontSize: 15, fontWeight: '800', color: COLORS.brandPrimary },
  errorBox: { backgroundColor: COLORS.redBg, padding: 10, borderRadius: 10, marginTop: 10 },
  errorText: { fontSize: 12, color: COLORS.redText, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  primaryBtn: { backgroundColor: COLORS.brandPrimary, borderRadius: 13, paddingVertical: 13, alignItems: 'center', marginTop: 16 },
  primaryBtnText: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  secondaryBtn: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 13, paddingVertical: 13, alignItems: 'center' },
  secondaryBtnText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  successCircle: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.brandPrimary, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  confirmTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  confirmSub: { fontSize: 12, color: COLORS.brandSecondary, fontWeight: '600', marginTop: 4 },
});
