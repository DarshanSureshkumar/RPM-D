import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme';
import { CustomerBooking } from '../types/marketplace';
import { getExpertSlotsApi, rescheduleBookingApi } from '../services/apiClient';
import { AppIcon } from './AppIcon';

interface Props {
  booking: CustomerBooking | null;
  customerName: string;
  onClose: () => void;
  onRescheduled: (updated: CustomerBooking) => void;
}

export function RescheduleBookingModal({ booking, customerName, onClose, onRescheduled }: Props) {
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [dates, setDates] = useState<Array<{ date: string; blocked: boolean; slots: Array<{ time: string; available: boolean; booked: boolean }> }>>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [reason, setReason] = useState('');
  const [reasonFocused, setReasonFocused] = useState(false);
  const [fee, setFee] = useState(0);
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (!booking) return;
    let active = true;
    setLoadingSlots(true);
    setError('');
    setConfirmStep(false);
    setReason('');
    setSelectedTime('');

    getExpertSlotsApi(booking.expertId, booking.serviceId, booking.durationMins)
      .then((res) => {
        if (!active) return;
        setDates(res.dates || []);
        const firstOpen = res.dates.find((d) => !d.blocked) || res.dates[0];
        setSelectedDate(firstOpen ? firstOpen.date : '');
        setFee(res.standardRescheduleFee || 0);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch expert availability.');
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
    };
  }, [booking]);

  if (!booking) return null;

  const activeDateObj = dates.find((d) => d.date === selectedDate);

  const handleConfirmReschedule = async () => {
    if (!selectedDate || !selectedTime) {
      setError('Please select an available date and time slot.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const updated = await rescheduleBookingApi(booking.bookingId, {
        newDate: selectedDate,
        newTime: selectedTime,
        reschedulingFee: fee,
        reason: reason.trim() || 'Customer requested reschedule',
        actor: customerName,
      });
      onRescheduled({
        ...booking,
        originalDate: updated.originalDate || booking.originalDate || booking.date,
        originalTime: updated.originalTime || booking.originalTime || booking.time,
        date: updated.date || selectedDate,
        time: updated.time || selectedTime,
        bookingStatus: 'Rescheduled',
        reschedulingFee: updated.reschedulingFee ?? fee,
        totalAmount: updated.totalAmount ?? booking.totalAmount + fee,
        rescheduleHistory: updated.rescheduleHistory || booking.rescheduleHistory,
        statusHistory: updated.statusHistory || booking.statusHistory,
      });
      Alert.alert(
        'Booking Rescheduled',
        `${booking.bookingId} moved to ${selectedDate} at ${selectedTime}. Both you and ${booking.expertName} have been notified.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reschedule failed. Please try another slot.');
      setConfirmStep(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={!!booking} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          {/* Top 56px Yellow Icon Circle */}
          <View style={styles.iconCircle}>
            <AppIcon name="bookings" size={24} color={COLORS.black} />
          </View>

          <Text style={styles.title}>Reschedule Booking</Text>
          <Text style={styles.subtitle}>{booking.bookingId} • {booking.expertName}</Text>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollArea}>
            <View style={styles.currentBox}>
              <Text style={styles.currentLbl}>CURRENT SCHEDULE</Text>
              <Text style={styles.currentVal}>{booking.date} at {booking.time}</Text>
              {booking.originalDate && (
                <Text style={styles.meta}>Original slot: {booking.originalDate} at {booking.originalTime}</Text>
              )}
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {loadingSlots ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={styles.meta}>Checking real-time expert availability...</Text>
              </View>
            ) : !confirmStep ? (
              <>
                <Text style={styles.label}>1. Select New Date</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  {dates.map((d) => {
                    const active = selectedDate === d.date;
                    return (
                      <TouchableOpacity
                        key={d.date}
                        disabled={d.blocked}
                        onPress={() => {
                          setSelectedDate(d.date);
                          setSelectedTime('');
                          setError('');
                        }}
                        style={[
                          styles.chip,
                          active && styles.chipActive,
                          d.blocked && styles.chipDisabled,
                        ]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {d.date} {d.blocked ? '(Blocked)' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.label}>2. Select Available Time Slot</Text>
                <View style={styles.slotGrid}>
                  {(activeDateObj?.slots || []).map((s) => {
                    const active = selectedTime === s.time;
                    return (
                      <TouchableOpacity
                        key={s.time}
                        disabled={!s.available}
                        onPress={() => {
                          setSelectedTime(s.time);
                          setError('');
                        }}
                        style={[
                          styles.slotPill,
                          active && styles.slotPillActive,
                          !s.available && styles.slotPillBooked,
                        ]}
                      >
                        <Text
                          style={[
                            styles.slotText,
                            active && styles.slotTextActive,
                            !s.available && styles.slotTextBooked,
                          ]}
                        >
                          {s.time} {s.booked ? '(Booked)' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>3. Reason (Optional)</Text>
                <TextInput
                  value={reason}
                  onFocus={() => setReasonFocused(true)}
                  onBlur={() => setReasonFocused(false)}
                  onChangeText={setReason}
                  placeholder="e.g., Travel delay, need evening slot"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, reasonFocused && styles.inputFocused]}
                />

                <View style={styles.feeBox}>
                  <Text style={styles.feeTitle}>Rescheduling Policy & Fee</Text>
                  <Text style={styles.meta}>Rescheduling Fee: {fee > 0 ? `₹${fee}` : '₹0 (Free reschedule within policy window)'}</Text>
                  <Text style={styles.meta}>Price Difference: ₹0 • Existing booking record will be updated without duplicates.</Text>
                </View>

                <View style={styles.stackedBtns}>
                  <TouchableOpacity
                    disabled={!selectedDate || !selectedTime}
                    onPress={() => setConfirmStep(true)}
                    style={[styles.primaryBtn, (!selectedDate || !selectedTime) && { opacity: 0.45 }]}
                  >
                    <Text style={styles.primaryBtnText}>Review & Confirm Reschedule</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={onClose} style={styles.secondaryBtn}>
                    <Text style={styles.secondaryBtnText}>Close</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.confirmBox}>
                <Text style={styles.confirmTitle}>Confirm Your New Schedule</Text>
                <Text style={styles.meta}>From: {booking.date} at {booking.time}</Text>
                <Text style={[styles.currentVal, { marginTop: 4 }]}>To: {selectedDate} at {selectedTime}</Text>
                <Text style={[styles.meta, { marginTop: 6 }]}>Applicable Rescheduling Fee: ₹{fee}</Text>
                <Text style={styles.meta}>Both you and {booking.expertName} will be notified immediately once the slot is validated.</Text>

                <View style={styles.stackedBtns}>
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleConfirmReschedule} disabled={submitting}>
                    {submitting ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <Text style={styles.primaryBtnText}>Confirm Reschedule</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.secondaryBtn} onPress={() => setConfirmStep(false)} disabled={submitting}>
                    <Text style={styles.secondaryBtnText}>Back</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '88%',
    maxWidth: 360,
    maxHeight: '86%',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.dialog,
    padding: 24,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: FONTS.extrabold,
    fontSize: 20,
    color: COLORS.black,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  scrollArea: {
    flexGrow: 0,
  },
  currentBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.listItem,
    padding: 12,
    marginBottom: 12,
  },
  currentLbl: {
    fontFamily: FONTS.extrabold,
    fontSize: 11,
    letterSpacing: 0.5,
    color: COLORS.primary,
  },
  currentVal: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.black,
    marginTop: 2,
  },
  meta: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  centerBox: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  errorBox: { backgroundColor: COLORS.redBg, borderRadius: RADIUS.listItem, padding: 12, marginBottom: 10 },
  errorText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.destructive },
  label: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.black, marginTop: 8, marginBottom: 6 },
  chip: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    minHeight: 40,
    justifyContent: 'center',
    marginRight: 8,
  },
  chipActive: { backgroundColor: COLORS.black },
  chipDisabled: { opacity: 0.4 },
  chipText: { fontFamily: FONTS.semibold, fontSize: 12, color: COLORS.black },
  chipTextActive: { fontFamily: FONTS.bold, color: COLORS.accent },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  slotPill: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    minHeight: 40,
    justifyContent: 'center',
  },
  slotPillActive: { backgroundColor: COLORS.primary },
  slotPillBooked: { backgroundColor: COLORS.surface, opacity: 0.45 },
  slotText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.black },
  slotTextActive: { color: COLORS.white },
  slotTextBooked: { color: COLORS.textMuted, textDecorationLine: 'line-through' },
  input: {
    height: 52,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: RADIUS.input,
    paddingHorizontal: 16,
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.black,
  },
  inputFocused: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
  },
  feeBox: {
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.listItem,
    padding: 12,
    marginTop: 12,
  },
  feeTitle: { fontFamily: FONTS.extrabold, fontSize: 12, color: COLORS.black },
  confirmBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.listItem,
    padding: 16,
  },
  confirmTitle: { fontFamily: FONTS.extrabold, fontSize: 16, color: COLORS.black, marginBottom: 6 },
  stackedBtns: {
    gap: 8,
    marginTop: 16,
  },
  primaryBtn: {
    width: '100%',
    height: 52,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.white,
  },
  secondaryBtn: {
    width: '100%',
    height: 52,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.black,
  },
});
