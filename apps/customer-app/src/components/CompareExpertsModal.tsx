import React, { useEffect, useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
} from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme';
import { PublicExpert } from '../types/marketplace';
import { compareExpertsApi } from '../services/apiClient';
import { AppIcon } from './AppIcon';

interface ComparedExpert {
  id: string;
  code: string;
  name: string;
  initials: string;
  title: string;
  profilePhotoUrl: string | null;
  verified: boolean;
  category: string;
  expertiseArea: string;
  services: { id: string; name: string; price: number; durationMins: number }[];
  experienceYears: number | null;
  qualifications: string;
  rating: number | null;
  reviewsCount: number;
  startingPrice: number | null;
  maxPrice: number | null;
  deliveryModes: string[];
  serviceableLocalities: string[];
  nextAvailableSlot: string;
  bookingPolicy: string;
}

interface Props {
  visible: boolean;
  selectedIds: string[];
  allExperts: PublicExpert[];
  onClose: () => void;
  onRemove: (id: string) => void;
  onReplace: (oldId: string, newId: string) => void;
  onViewProfile: (expertId: string) => void;
  onBookNow: (expertId: string) => void;
}

export function CompareExpertsModal({
  visible,
  selectedIds,
  allExperts,
  onClose,
  onRemove,
  onReplace,
  onViewProfile,
  onBookNow,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [compared, setCompared] = useState<ComparedExpert[]>([]);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setReplaceTargetId(null);
      return;
    }
    if (selectedIds.length === 0) {
      setCompared([]);
      setError('');
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    compareExpertsApi(selectedIds)
      .then((res) => {
        if (!active) return;
        setCompared(res.experts || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load comparison from backend.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, selectedIds]);

  // Neutral difference indicators (highlight meaningful numeric differences without unfair ranking)
  const diffs = useMemo(() => {
    const prices = compared.map((e) => e.startingPrice).filter((v): v is number => v !== null && v > 0);
    const exps = compared.map((e) => e.experienceYears).filter((v): v is number => v !== null);
    const ratings = compared.map((e) => e.rating).filter((v): v is number => v !== null);
    return {
      minPrice: prices.length > 1 ? Math.min(...prices) : null,
      maxExp: exps.length > 1 ? Math.max(...exps) : null,
      maxRating: ratings.length > 1 ? Math.max(...ratings) : null,
    };
  }, [compared]);

  const replacementCandidates = useMemo(
    () => allExperts.filter((e) => !selectedIds.includes(e.id)),
    [allExperts, selectedIds]
  );

  const rows: { label: string; render: (e: ComparedExpert) => React.ReactNode }[] = [
    {
      label: 'Expertise',
      render: (e) => (
        <Text style={styles.cellText}>
          {e.category} • {e.expertiseArea}
        </Text>
      ),
    },
    {
      label: 'Verification',
      render: (e) => (
        <View style={styles.verifiedPill}>
          <Text style={styles.verifiedPillText}>{e.verified ? '✓ Verified Expert' : 'Pending'}</Text>
        </View>
      ),
    },
    {
      label: 'Ratings & Reviews',
      render: (e) => (
        <Text
          style={[
            styles.cellText,
            diffs.maxRating !== null && e.rating === diffs.maxRating && styles.diffHighlight,
          ]}
        >
          {e.rating !== null ? `★ ${e.rating} (${e.reviewsCount} reviews)` : 'No ratings yet'}
        </Text>
      ),
    },
    {
      label: 'Experience',
      render: (e) => (
        <Text
          style={[
            styles.cellText,
            diffs.maxExp !== null && e.experienceYears === diffs.maxExp && styles.diffHighlight,
          ]}
        >
          {e.experienceYears !== null ? `${e.experienceYears} years` : 'Not provided'}
        </Text>
      ),
    },
    {
      label: 'Qualifications',
      render: (e) => <Text style={styles.cellText}>{e.qualifications || 'Not provided'}</Text>,
    },
    {
      label: 'Pricing',
      render: (e) => (
        <Text
          style={[
            styles.cellText,
            diffs.minPrice !== null && e.startingPrice === diffs.minPrice && styles.diffHighlight,
          ]}
        >
          {e.startingPrice !== null
            ? e.maxPrice && e.maxPrice !== e.startingPrice
              ? `₹${e.startingPrice} – ₹${e.maxPrice}`
              : `From ₹${e.startingPrice}`
            : 'Custom / Not listed'}
        </Text>
      ),
    },
    {
      label: 'Services',
      render: (e) => (
        <Text style={styles.cellText}>
          {e.services.length > 0 ? e.services.map((s) => s.name).join(', ') : 'No published services yet'}
        </Text>
      ),
    },
    {
      label: 'Delivery Modes',
      render: (e) => <Text style={styles.cellText}>{e.deliveryModes.join(' • ')}</Text>,
    },
    {
      label: 'Service Coverage',
      render: (e) => <Text style={styles.cellText}>{e.serviceableLocalities.join(', ')}</Text>,
    },
    {
      label: 'Next Available Slot',
      render: (e) => <Text style={[styles.cellText, { fontWeight: '700', color: COLORS.brandDark }]}>{e.nextAvailableSlot}</Text>,
    },
    {
      label: 'Booking Policy',
      render: (e) => <Text style={styles.cellText}>{e.bookingPolicy}</Text>,
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Compare Experts ({selectedIds.length}/4)</Text>
              <Text style={styles.subtitle}>Live comparison from verified backend profiles</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={COLORS.brandPrimary} />
              <Text style={styles.emptySub}>Loading live expert comparison...</Text>
            </View>
          ) : error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : compared.length === 0 ? (
            <View style={styles.centerBox}>
              <View style={styles.emptyIconCircle}>
                <AppIcon name="scale" size={24} color={COLORS.black} />
              </View>
              <Text style={styles.emptyTitle}>No Experts Selected</Text>
              <Text style={styles.emptySub}>
                Tap "+ Compare" on up to 4 experts from Home or Explore to compare their qualifications, pricing, delivery modes, and next available slots side by side.
              </Text>
              <TouchableOpacity style={styles.primaryBtn} onPress={onClose}>
                <Text style={styles.primaryBtnText}>Browse Experts</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Optional Replace Picker */}
              {replaceTargetId && (
                <View style={styles.replaceBox}>
                  <Text style={styles.replaceTitle}>Choose Replacement Expert:</Text>
                  {replacementCandidates.length === 0 ? (
                    <Text style={styles.emptySub}>All available experts are already selected.</Text>
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {replacementCandidates.map((cand) => (
                        <TouchableOpacity
                          key={cand.id}
                          style={styles.replaceChip}
                          onPress={() => {
                            onReplace(replaceTargetId, cand.id);
                            setReplaceTargetId(null);
                          }}
                        >
                          <Text style={styles.replaceChipText}>{cand.name}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                  <TouchableOpacity onPress={() => setReplaceTargetId(null)}>
                    <Text style={styles.cancelLink}>Cancel Replace</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Side-by-side scrollable matrix */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  {/* Expert Header Cards Row */}
                  <View style={styles.matrixRow}>
                    <View style={styles.labelCol}>
                      <Text style={styles.labelColHead}>Attributes</Text>
                    </View>
                    {compared.map((exp) => {
                      const hasPhoto = Boolean(exp.profilePhotoUrl && !exp.profilePhotoUrl.startsWith('data:image/svg'));
                      return (
                        <View key={exp.id} style={styles.expertColHeader}>
                          {hasPhoto ? (
                            <Image source={{ uri: exp.profilePhotoUrl! }} style={styles.avatarImg} />
                          ) : (
                            <View style={styles.avatar}>
                              <Text style={styles.avatarText}>{exp.initials}</Text>
                            </View>
                          )}
                          <Text style={styles.expName} numberOfLines={2}>{exp.name}</Text>
                          <Text style={styles.expTitle} numberOfLines={1}>{exp.title}</Text>
                          <View style={styles.miniActionRow}>
                            <TouchableOpacity onPress={() => setReplaceTargetId(exp.id)} style={styles.miniBtn}>
                              <Text style={styles.miniBtnText}>Replace</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => onRemove(exp.id)} style={[styles.miniBtn, { borderColor: COLORS.redText }]}>
                              <Text style={[styles.miniBtnText, { color: COLORS.redText }]}>Remove</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  {/* Comparison Rows */}
                  {rows.map((row, rIdx) => (
                    <View key={row.label} style={[styles.matrixRow, rIdx % 2 === 0 && styles.matrixRowAlt]}>
                      <View style={styles.labelCol}>
                        <Text style={styles.rowLabel}>{row.label}</Text>
                      </View>
                      {compared.map((exp) => (
                        <View key={`${row.label}-${exp.id}`} style={styles.valueCol}>
                          {row.render(exp)}
                        </View>
                      ))}
                    </View>
                  ))}

                  {/* Action Buttons Row */}
                  <View style={styles.matrixRow}>
                    <View style={styles.labelCol}>
                      <Text style={styles.rowLabel}>Actions</Text>
                    </View>
                    {compared.map((exp) => (
                      <View key={`act-${exp.id}`} style={[styles.valueCol, { gap: 6 }]}>
                        <TouchableOpacity style={styles.outlineBtn} onPress={() => onViewProfile(exp.id)}>
                          <Text style={styles.outlineBtnText}>View Profile</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.primaryBtnSm} onPress={() => onBookNow(exp.id)}>
                          <Text style={styles.primaryBtnText}>Book Now</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </View>
              </ScrollView>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: COLORS.scrim, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.dialog,
    borderTopRightRadius: RADIUS.dialog,
    padding: 24,
    maxHeight: '90%',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { fontFamily: FONTS.extrabold, fontSize: 20, color: COLORS.black },
  subtitle: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn: { backgroundColor: COLORS.surface, borderRadius: RADIUS.pill, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center' },
  closeText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.black },
  centerBox: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16, gap: 10 },
  emptyIconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: FONTS.extrabold, fontSize: 18, color: COLORS.black },
  emptySub: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 19 },
  errorBox: { backgroundColor: COLORS.redBg, borderRadius: RADIUS.listItem, padding: 12, marginVertical: 12 },
  errorText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.destructive },
  replaceBox: { backgroundColor: COLORS.surface, borderRadius: RADIUS.listItem, padding: 12, marginBottom: 12, gap: 8 },
  replaceTitle: { fontFamily: FONTS.extrabold, fontSize: 12, color: COLORS.black },
  replaceChip: { backgroundColor: COLORS.accent, borderRadius: RADIUS.pill, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', marginRight: 8 },
  replaceChipText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.black },
  cancelLink: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.destructive, marginTop: 2 },
  matrixRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.white },
  matrixRowAlt: { backgroundColor: COLORS.surface },
  labelCol: { width: 106, padding: 10, justifyContent: 'center', borderRightWidth: 1, borderRightColor: COLORS.border, backgroundColor: COLORS.accent },
  labelColHead: { fontFamily: FONTS.extrabold, fontSize: 11, color: COLORS.black },
  rowLabel: { fontFamily: FONTS.extrabold, fontSize: 11, color: COLORS.black },
  expertColHeader: { width: 168, padding: 12, alignItems: 'center', borderRightWidth: 1, borderRightColor: COLORS.border, gap: 4 },
  valueCol: { width: 168, padding: 10, justifyContent: 'center', borderRightWidth: 1, borderRightColor: COLORS.border },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.black, alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: COLORS.accent },
  avatarText: { fontFamily: FONTS.extrabold, color: COLORS.accent, fontSize: 14 },
  expName: { fontFamily: FONTS.extrabold, fontSize: 13, color: COLORS.black, textAlign: 'center' },
  expTitle: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.textSecondary, textAlign: 'center' },
  miniActionRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  miniBtn: { backgroundColor: COLORS.surface, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5 },
  miniBtnText: { fontFamily: FONTS.bold, fontSize: 10, color: COLORS.black },
  cellText: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.black, lineHeight: 16 },
  diffHighlight: { fontFamily: FONTS.extrabold, color: COLORS.primary },
  verifiedPill: { backgroundColor: COLORS.accent, borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 4, alignSelf: 'flex-start' },
  verifiedPillText: { fontFamily: FONTS.bold, fontSize: 10, color: COLORS.black },
  primaryBtn: { width: '100%', height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  primaryBtnSm: { backgroundColor: COLORS.primary, borderRadius: RADIUS.pill, minHeight: 40, justifyContent: 'center', alignItems: 'center' },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.white },
  outlineBtn: { backgroundColor: COLORS.surface, borderRadius: RADIUS.pill, minHeight: 40, justifyContent: 'center', alignItems: 'center' },
  outlineBtnText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.black },
});
