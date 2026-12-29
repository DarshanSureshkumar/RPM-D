import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  BackHandler,
} from 'react-native';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme';
import { CHENNAI_LOCALITIES } from '../data/marketplaceData';
import { requestCustomerOtp, verifyCustomerOtp } from '../services/apiClient';
import { RpmLogo } from '../components/RpmLogo';
import { AppIcon } from '../components/AppIcon';
import { AmbientBackdrop } from '../components/AmbientBackdrop';

type Stage = 'splash' | 'onboarding' | 'setup' | 'phone-auth' | 'otp-verify' | 'login' | 'register' | 'forgot';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'AE +971' },
  { code: '+65', label: 'SG +65' },
];

export interface CustomerSession {
  name: string;
  email: string;
  phone: string;
  language: 'English' | 'தமிழ் (Tamil)';
  city: string;
  locality: string;
  pincode: string;
  phoneVerified?: boolean;
}

interface Props {
  onAuthenticated: (session: CustomerSession) => void;
}

export function AuthOnboarding({ onAuthenticated }: Props) {
  const [stage, setStage] = useState<Stage>('phone-auth');
  const [slide, setSlide] = useState(0);

  // Android hardware back button: step back through auth screens
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stage === 'otp-verify') {
        setStage('phone-auth');
        return true;
      }
      if (stage === 'register' || stage === 'forgot') {
        setStage('login');
        return true;
      }
      if (stage === 'login' || stage === 'setup' || stage === 'onboarding') {
        setStage('phone-auth');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stage]);
  const [language, setLanguage] = useState<'English' | 'தமிழ் (Tamil)'>('English');
  const [selectedLocId, setSelectedLocId] = useState(CHENNAI_LOCALITIES[0].id);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Phone OTP State (no hardcoded OTP in frontend — validated strictly by backend)
  const [countryCode, setCountryCode] = useState('+91');
  const [mobileNumber, setMobileNumber] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '']);
  const otpRefs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpSuccessMsg, setOtpSuccessMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Existing Email/Password fallback state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('karthik.s@example.in');
  const [phone, setPhone] = useState('+91 98401 22104');
  const [password, setPassword] = useState('123456');

  const chosenLoc = CHENNAI_LOCALITIES.find((l) => l.id === selectedLocId) || CHENNAI_LOCALITIES[0];

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const slides = [
    {
      tag: 'Verified Experts in Chennai',
      title: 'Discover Trusted Professionals',
      desc: 'Book verified professionals across configurable areas of expertise in Chennai.',
    },
    {
      tag: 'Flexible Booking Models',
      title: 'Schedule, Instant or Quote',
      desc: 'Choose scheduled slots, instant requests, custom quotations, recurring sessions, or multi-session packages.',
    },
    {
      tag: 'Online or In-Person',
      title: 'Transparent Pricing & Delivery',
      desc: 'Meet online, at the expert’s office, or at your Chennai address with clear pricing and verified receipts.',
    },
  ];

  const completeDemoAuth = () => {
    onAuthenticated({
      name: name.trim() || 'Karthik Subramanian',
      email: email.trim() || 'karthik.s@example.in',
      phone: phone.trim() || '+91 98401 22104',
      language,
      city: chosenLoc.city,
      locality: chosenLoc.locality,
      pincode: chosenLoc.pincode,
      phoneVerified: true,
    });
  };

  // Step 1: Request SMS OTP from backend
  const handleSendOtp = async () => {
    const cleaned = mobileNumber.replace(/[^\d]/g, '');
    if (!/^\d{10}$/.test(cleaned)) {
      setOtpError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setOtpError('');
    setOtpSuccessMsg('');
    setOtpLoading(true);
    try {
      const res = await requestCustomerOtp(countryCode, cleaned);
      setOtpDigits(['', '', '', '', '']);
      setResendCooldown(30);
      setStage('otp-verify');
      setOtpSuccessMsg(res.message);
      setTimeout(() => otpRefs.current[0]?.focus(), 120);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Unable to send OTP. Check backend connection.');
    } finally {
      setOtpLoading(false);
    }
  };

  // Auto-advance & backspace handling for 5-digit OTP inputs
  const handleOtpChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/[^\d]/g, '');
    setOtpError('');

    if (digitsOnly.length > 1) {
      const next = ['', '', '', '', ''];
      for (let i = 0; i < 5; i += 1) {
        next[i] = digitsOnly[i] || '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(digitsOnly.length, 4);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const updated = [...otpDigits];
    updated[index] = digitsOnly;
    setOtpDigits(updated);
    if (digitsOnly && index < 4) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  // Step 2: Verify 5-digit OTP against backend & receive JWT session
  const handleVerifyOtp = async () => {
    const code = otpDigits.join('');
    if (!/^\d{5}$/.test(code)) {
      setOtpError('Please enter all 5 digits of the OTP.');
      return;
    }
    setOtpError('');
    setOtpLoading(true);
    try {
      const res = await verifyCustomerOtp({
        countryCode,
        mobileNumber: mobileNumber.replace(/[^\d]/g, ''),
        otp: code,
        name: name.trim() || undefined,
        locality: chosenLoc.locality,
        city: chosenLoc.city,
        pincode: chosenLoc.pincode,
      });
      setOtpSuccessMsg(
        res.isNewCustomer
          ? '✓ Verified! New customer account created.'
          : '✓ Verified! Welcome back.'
      );
      setTimeout(() => {
        onAuthenticated({
          name: res.user.name,
          email: res.user.email,
          phone: res.user.phone,
          language,
          city: res.user.city || chosenLoc.city,
          locality: res.user.locality || chosenLoc.locality,
          pincode: res.user.pincode || chosenLoc.pincode,
          phoneVerified: true,
        });
      }, 450);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || otpLoading) return;
    await handleSendOtp();
  };

  const handleEmailLogin = () => {
    if (!email.trim() || password.length < 6) {
      Alert.alert('Validation', 'Please enter your email and password (min 6 characters).');
      return;
    }
    completeDemoAuth();
  };

  return (
    <View style={{ flex: 1 }}>
      <AmbientBackdrop />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Header Block */}
      <View style={styles.topBar}>
        <RpmLogo variant="light" subtitle="SERVICES MARKETPLACE" />
        <TouchableOpacity style={styles.demoBtn} onPress={completeDemoAuth}>
          <Text style={styles.demoBtnText}>Demo Login</Text>
        </TouchableOpacity>
      </View>

      {/* Playful Yellow Accent Hero Strip */}
      <View style={styles.yellowBlock}>
        <View style={styles.yellowIconCircle}>
          <AppIcon name="shield" size={20} color={COLORS.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.yellowTitle}>VERIFIED EXPERTS</Text>
          <Text style={styles.yellowSub}>{chosenLoc.locality}, {chosenLoc.city}</Text>
        </View>
        <Text style={styles.bigStat}>01</Text>
      </View>

      {/* PHONE NUMBER SMS OTP LOGIN / REGISTRATION SCREEN */}
      {stage === 'phone-auth' && (
        <View style={styles.card}>
          <View style={styles.pill}>
            <AppIcon name="phone" size={16} color={COLORS.black} />
            <Text style={styles.pillText}>SMS OTP Authentication</Text>
          </View>
          <Text style={styles.h1}>Login or Sign Up</Text>
          <Text style={styles.subtitle}>
            Enter your 10-digit mobile number to receive a 5-digit verification OTP. Existing accounts sign in automatically; new numbers register in one step.
          </Text>

          <Text style={styles.label}>Country Code</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            <View style={styles.rowGap}>
              {COUNTRY_CODES.map((c) => {
                const active = countryCode === c.code;
                return (
                  <TouchableOpacity
                    key={c.code}
                    onPress={() => setCountryCode(c.code)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <Text style={styles.label}>10-Digit Mobile Number *</Text>
          <View style={styles.phoneInputRow}>
            <View style={styles.ccBox}>
              <Text style={styles.ccText}>{countryCode}</Text>
            </View>
            <TextInput
              style={[styles.input, { flex: 1 }, focusedField === 'mobile' && styles.inputFocused]}
              value={mobileNumber}
              onFocus={() => setFocusedField('mobile')}
              onBlur={() => setFocusedField(null)}
              onChangeText={(txt) => {
                setMobileNumber(txt.replace(/[^\d]/g, '').slice(0, 10));
                setOtpError('');
              }}
              keyboardType="number-pad"
              maxLength={10}
              placeholder="9840122104"
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          <Text style={styles.label}>Full Name (Optional for New Customers)</Text>
          <TextInput
            style={[styles.input, focusedField === 'name' && styles.inputFocused]}
            value={name}
            onFocus={() => setFocusedField('name')}
            onBlur={() => setFocusedField(null)}
            onChangeText={setName}
            placeholder="e.g., Karthik Subramanian"
            placeholderTextColor={COLORS.textMuted}
          />

          {otpError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{otpError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryBtn, otpLoading && { opacity: 0.7 }]}
            onPress={handleSendOtp}
            disabled={otpLoading}
          >
            {otpLoading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.primaryBtnText}>Send OTP</Text>
            )}
          </TouchableOpacity>

          <View style={styles.altRow}>
            <TouchableOpacity style={styles.altTouch} onPress={() => setStage('setup')}>
              <AppIcon name="pin" size={16} color={COLORS.primary} />
              <Text style={styles.link}>Language & Locality</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.altTouch} onPress={() => setStage('login')}>
              <AppIcon name="mail" size={16} color={COLORS.primary} />
              <Text style={styles.link}>Email Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 5-DIGIT OTP VERIFICATION SCREEN */}
      {stage === 'otp-verify' && (
        <View style={styles.card}>
          <View style={styles.pill}>
            <AppIcon name="shield" size={16} color={COLORS.black} />
            <Text style={styles.pillText}>Step 2 of 2 • Verify Mobile</Text>
          </View>
          <Text style={styles.h1}>Enter 5-Digit OTP</Text>
          <Text style={styles.subtitle}>
            We sent a 5-digit verification code to{' '}
            <Text style={{ fontFamily: FONTS.extrabold, color: COLORS.black }}>
              {countryCode} {mobileNumber}
            </Text>
          </Text>

          <View style={styles.otpRow}>
            {otpDigits.map((digit, idx) => (
              <TextInput
                key={idx}
                ref={(el) => {
                  otpRefs.current[idx] = el;
                }}
                value={digit}
                onFocus={() => setFocusedField(`otp-${idx}`)}
                onBlur={() => setFocusedField(null)}
                onChangeText={(val) => handleOtpChange(idx, val)}
                onKeyPress={({ nativeEvent }) => handleOtpKeyPress(idx, nativeEvent.key)}
                keyboardType="number-pad"
                maxLength={5}
                textAlign="center"
                style={[
                  styles.otpBox,
                  digit ? styles.otpBoxFilled : null,
                  focusedField === `otp-${idx}` && styles.inputFocused,
                ]}
              />
            ))}
          </View>

          {otpError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{otpError}</Text>
            </View>
          ) : null}

          {otpSuccessMsg ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{otpSuccessMsg}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryBtn, otpLoading && { opacity: 0.7 }]}
            onPress={handleVerifyOtp}
            disabled={otpLoading}
          >
            {otpLoading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.primaryBtnText}>Verify OTP</Text>
            )}
          </TouchableOpacity>

          <View style={styles.altRow}>
            <TouchableOpacity style={styles.altTouch} onPress={handleResendOtp} disabled={resendCooldown > 0 || otpLoading}>
              <Text style={[styles.link, resendCooldown > 0 && { color: COLORS.textMuted }]}>
                {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.altTouch}
              onPress={() => {
                setOtpDigits(['', '', '', '', '']);
                setOtpError('');
                setOtpSuccessMsg('');
                setStage('phone-auth');
              }}
            >
              <Text style={styles.link}>Change Mobile Number</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {stage === 'onboarding' && (
        <View style={styles.card}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>{slides[slide].tag}</Text>
          </View>
          <Text style={styles.h1}>{slides[slide].title}</Text>
          <Text style={styles.subtitle}>{slides[slide].desc}</Text>
          <View style={styles.dots}>
            {slides.map((_, i) => (
              <View key={i} style={[styles.dot, i === slide && styles.dotActive]} />
            ))}
          </View>
          {slide < slides.length - 1 ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setSlide(slide + 1)}>
              <Text style={styles.primaryBtnText}>Next</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setStage('phone-auth')}>
              <Text style={styles.primaryBtnText}>Continue with Mobile OTP</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {stage === 'setup' && (
        <View style={styles.card}>
          <Text style={styles.h1}>Language & Chennai Locality</Text>
          <Text style={styles.label}>Preferred Language</Text>
          <View style={styles.rowGap}>
            {(['English', 'தமிழ் (Tamil)'] as const).map((lang) => (
              <TouchableOpacity
                key={lang}
                onPress={() => setLanguage(lang)}
                style={[styles.chip, language === lang && styles.chipActive]}
              >
                <Text style={[styles.chipText, language === lang && styles.chipTextActive]}>{lang}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>Select Serviceable Chennai Locality</Text>
          <View style={styles.locWrap}>
            {CHENNAI_LOCALITIES.map((loc) => (
              <TouchableOpacity
                key={loc.id}
                onPress={() => setSelectedLocId(loc.id)}
                style={[styles.chip, selectedLocId === loc.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedLocId === loc.id && styles.chipTextActive]}>
                  {loc.locality} ({loc.pincode})
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.primaryBtn} onPress={() => setStage('phone-auth')}>
            <Text style={styles.primaryBtnText}>Continue to Mobile OTP Login</Text>
          </TouchableOpacity>
        </View>
      )}

      {stage === 'login' && (
        <View style={styles.card}>
          <Text style={styles.h1}>Email Login</Text>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={[styles.input, focusedField === 'email' && styles.inputFocused]}
            value={email}
            onFocus={() => setFocusedField('email')}
            onBlur={() => setFocusedField(null)}
            onChangeText={setEmail}
            autoCapitalize="none"
          />
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={[styles.input, focusedField === 'pwd' && styles.inputFocused]}
            value={password}
            onFocus={() => setFocusedField('pwd')}
            onBlur={() => setFocusedField(null)}
            onChangeText={setPassword}
            secureTextEntry
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleEmailLogin}>
            <Text style={styles.primaryBtnText}>Login</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => setStage('phone-auth')}>
            <Text style={styles.secondaryBtnText}>Back to Mobile OTP Login</Text>
          </TouchableOpacity>
        </View>
      )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: 'transparent',
    padding: SPACING.lg,
    gap: SPACING.blockGap,
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'transparent',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  demoBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 16,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
  },
  demoBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.black,
  },
  yellowBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.card,
    padding: 18,
  },
  yellowIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yellowTitle: {
    fontFamily: FONTS.extrabold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: COLORS.black,
  },
  yellowSub: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.black,
    marginTop: 2,
  },
  bigStat: {
    fontFamily: FONTS.extrabold,
    fontSize: 48,
    lineHeight: 50,
    color: COLORS.black,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: RADIUS.card,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    marginBottom: 12,
  },
  pillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.black,
  },
  h1: {
    fontFamily: FONTS.extrabold,
    fontSize: 24,
    color: COLORS.black,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  label: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.black,
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    height: 52,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: RADIUS.input,
    paddingHorizontal: 16,
    fontFamily: FONTS.medium,
    fontSize: 14,
    backgroundColor: COLORS.surface,
    color: COLORS.black,
  },
  inputFocused: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ccBox: {
    height: 52,
    justifyContent: 'center',
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.input,
    paddingHorizontal: 14,
  },
  ccText: {
    fontFamily: FONTS.extrabold,
    fontSize: 14,
    color: COLORS.black,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 14,
  },
  otpBox: {
    flex: 1,
    height: 52,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: RADIUS.input,
    fontFamily: FONTS.extrabold,
    fontSize: 20,
    color: COLORS.black,
    backgroundColor: COLORS.surface,
  },
  otpBoxFilled: {
    borderColor: COLORS.black,
    backgroundColor: COLORS.accent,
  },
  errorBox: {
    marginTop: 12,
    backgroundColor: COLORS.redBg,
    borderRadius: RADIUS.listItem,
    padding: 12,
  },
  errorText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.destructive,
  },
  successBox: {
    marginTop: 12,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.listItem,
    padding: 12,
  },
  successText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.black,
  },
  primaryBtn: {
    height: 52,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 15,
  },
  secondaryBtn: {
    height: 52,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  secondaryBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.black,
    fontSize: 14,
  },
  altRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  altTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 4,
  },
  link: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.primary,
  },
  rowGap: { flexDirection: 'row', gap: 8 },
  locWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  chipActive: {
    backgroundColor: COLORS.black,
  },
  chipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.black,
  },
  chipTextActive: {
    fontFamily: FONTS.bold,
    color: COLORS.accent,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginVertical: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.muted },
  dotActive: { width: 24, backgroundColor: COLORS.primary },
});
