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
import { COLORS, SHADOW } from '../theme';
import { CustomerBooking } from '../types/marketplace';
import { getExpertSlotsApi, rescheduleBookingApi } from '../services/apiClient';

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

    getExpertSlotsApi(booking.expertId)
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
    <Modal visible={!!booking} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Reschedule Booking</Text>
              <Text style={styles.subtitle}>{booking.bookingId} • {booking.expertName}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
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
                <ActivityIndicator color={COLORS.brandPrimary} />
                <Text style={styles.meta}>Checking real-time expert availability...</Text>
              </View>
            ) : !confirmStep ? (
              <>
                <Text style={styles.label}>1. Select New Date</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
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
                  onChangeText={setReason}
                  placeholder="e.g., Travel delay, need evening slot"
                  style={styles.input}
                />

                <View style={styles.feeBox}>
                  <Text style={styles.feeTitle}>Rescheduling Policy & Fee</Text>
                  <Text style={styles.meta}>Rescheduling Fee: {fee > 0 ? `₹${fee}` : '₹0 (Free reschedule within policy window)'}</Text>
                  <Text style={styles.meta}>Price Difference: ₹0 • Existing booking record will be updated without duplicates.</Text>
                </View>

                <TouchableOpacity
                  disabled={!selectedDate || !selectedTime}
                  onPress={() => setConfirmStep(true)}
                  style={[styles.primaryBtn, (!selectedDate || !selectedTime) && { opacity: 0.45 }]}
                >
                  <Text style={styles.primaryBtnText}>Review & Confirm Reschedule</Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.confirmBox}>
                <Text style={styles.confirmTitle}>Confirm Your New Schedule</Text>
                <Text style={styles.meta}>From: {booking.date} at {booking.time}</Text>
                <Text style={[styles.currentVal, { marginTop: 4 }]}>To: {selectedDate} at {selectedTime}</Text>
                <Text style={[styles.meta, { marginTop: 6 }]}>Applicable Rescheduling Fee: ₹{fee}</Text>
                <Text style={styles.meta}>Both you and {booking.expertName} will be notified immediately once the slot is validated.</Text>

                <View style={styles.btnRow}>
                  <TouchableOpacity style={styles.outlineBtn} onPress={() => setConfirmStep(false)} disabled={submitting}>
                    <Text style={styles.outlineBtnText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.primaryBtnFlex} onPress={handleConfirmReschedule} disabled={submitting}>
                    {submitting ? (
                      <ActivityIndicator color={COLORS.brandDark} />
                    ) : (
                      <Text style={styles.primaryBtnText}>Confirm Reschedule</Text>
                    )}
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
  backdrop: { flex: 1, backgroundColor: 'rgba(11,31,27,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.mintBg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 4,
    borderTopColor: COLORS.brandPrimary,
    padding: 18,
    maxHeight: '88%',
    ...SHADOW.floating,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.brandDark },
  subtitle: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.mintBorder, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  closeText: { fontSize: 12, fontWeight: '700', color: COLORS.brandDark },
  currentBox: { backgroundColor: COLORS.white, borderRadius: 14, borderWidth: 1, borderColor: COLORS.mintBorder, padding: 12, marginBottom: 12 },
  currentLbl: { fontSize: 10, fontWeight: '800', color: COLORS.brandSecondary },
  currentVal: { fontSize: 14, fontWeight: '800', color: COLORS.brandDark, marginTop: 2 },
  meta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  centerBox: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  errorBox: { backgroundColor: COLORS.redBg, borderRadius: 12, padding: 10, marginBottom: 10 },
  errorText: { fontSize: 12, fontWeight: '700', color: COLORS.redText },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark, marginTop: 8, marginBottom: 6 },
  chip: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 8, marginRight: 8 },
  chipActive: { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary },
  chipDisabled: { opacity: 0.45 },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.brandDark, fontWeight: '800' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  slotPill: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.mintBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  slotPillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  slotPillBooked: { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
  slotText: { fontSize: 12, fontWeight: '700', color: COLORS.brandDark },
  slotTextActive: { color: COLORS.white },
  slotTextBooked: { color: COLORS.textMuted, textDecorationLine: 'line-through' },
  input: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  feeBox: { backgroundColor: COLORS.mintLight, borderRadius: 14, borderWidth: 1, borderColor: COLORS.mintBorder, padding: 12, marginTop: 12 },
  feeTitle: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  confirmBox: { backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.mintBorder, padding: 16 },
  confirmTitle: { fontSize: 15, fontWeight: '800', color: COLORS.brandDark, marginBottom: 6 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  outlineBtn: { flex: 1, borderWidth: 1.5, borderColor: COLORS.mintBorder, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  outlineBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  primaryBtn: { backgroundColor: COLORS.brandPrimary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 14 },
  primaryBtnFlex: { flex: 1, backgroundColor: COLORS.brandPrimary, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.brandDark },
});
