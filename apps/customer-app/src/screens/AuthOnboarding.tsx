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
} from 'react-native';
import { COLORS } from '../theme';
import { CHENNAI_LOCALITIES } from '../data/marketplaceData';
import { requestCustomerOtp, verifyCustomerOtp } from '../services/apiClient';
import { RpmLogo } from '../components/RpmLogo';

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
  const [language, setLanguage] = useState<'English' | 'தமிழ் (Tamil)'>('English');
  const [selectedLocId, setSelectedLocId] = useState(CHENNAI_LOCALITIES[0].id);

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

    // Support pasting all 5 digits at once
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
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.topBar}>
        <RpmLogo variant="light" subtitle="SERVICES MARKETPLACE" />
        <TouchableOpacity style={styles.demoBtn} onPress={completeDemoAuth}>
          <Text style={styles.demoBtnText}>Demo Login</Text>
        </TouchableOpacity>
      </View>

      {/* PHONE NUMBER SMS OTP LOGIN / REGISTRATION SCREEN */}
      {stage === 'phone-auth' && (
        <View style={styles.card}>
          <View style={styles.pill}>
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
              style={[styles.input, { flex: 1 }]}
              value={mobileNumber}
              onChangeText={(txt) => {
                setMobileNumber(txt.replace(/[^\d]/g, '').slice(0, 10));
                setOtpError('');
              }}
              keyboardType="number-pad"
              maxLength={10}
              placeholder="9840122104"
            />
          </View>

          <Text style={styles.label}>Full Name (Optional for New Customers)</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g., Karthik Subramanian"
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
            <TouchableOpacity onPress={() => setStage('setup')}>
              <Text style={styles.link}>Language & Locality</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setStage('login')}>
              <Text style={styles.link}>Email Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 5-DIGIT OTP VERIFICATION SCREEN */}
      {stage === 'otp-verify' && (
        <View style={styles.card}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>Step 2 of 2 • Verify Mobile</Text>
          </View>
          <Text style={styles.h1}>Enter 5-Digit OTP</Text>
          <Text style={styles.subtitle}>
            We sent a 5-digit verification code to{' '}
            <Text style={{ fontWeight: '800', color: COLORS.brandDark }}>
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
                onChangeText={(val) => handleOtpChange(idx, val)}
                onKeyPress={({ nativeEvent }) => handleOtpKeyPress(idx, nativeEvent.key)}
                keyboardType="number-pad"
                maxLength={5}
                textAlign="center"
                style={[styles.otpBox, digit ? styles.otpBoxFilled : null]}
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
            <TouchableOpacity onPress={handleResendOtp} disabled={resendCooldown > 0 || otpLoading}>
              <Text style={[styles.link, resendCooldown > 0 && { color: COLORS.textMuted }]}>
                {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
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
          <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" />
          <Text style={styles.label}>Password</Text>
          <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleEmailLogin}>
            <Text style={styles.primaryBtnText}>Login</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => setStage('phone-auth')}>
            <Text style={styles.secondaryBtnText}>Back to Mobile OTP Login</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: COLORS.mintBg, padding: 20, justifyContent: 'center' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBadge: { width: 40, height: 40, borderRadius: 13, backgroundColor: COLORS.brandDark, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: COLORS.brandPrimary, fontWeight: '900', fontSize: 15 },
  brandTitle: { fontSize: 17, fontWeight: '800', color: COLORS.brandDark },
  brandSub: { fontSize: 10, fontWeight: '700', color: COLORS.brandSecondary, letterSpacing: 0.7 },
  demoBtn: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.mintBorder, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  demoBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  card: { backgroundColor: COLORS.white, borderRadius: 24, padding: 22, borderWidth: 1, borderColor: COLORS.border },
  pill: { alignSelf: 'center', backgroundColor: COLORS.mintLight, paddingHorizontal: 13, paddingVertical: 5, borderRadius: 99, marginBottom: 10, borderWidth: 1, borderColor: COLORS.mintBorder },
  pillText: { fontSize: 11, fontWeight: '800', color: COLORS.brandDark },
  h1: { fontSize: 21, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center', marginBottom: 6 },
  subtitle: { fontSize: 12, lineHeight: 18, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, backgroundColor: COLORS.surfaceBg, color: COLORS.textPrimary },
  phoneInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ccBox: { borderWidth: 1, borderColor: COLORS.mintBorder, backgroundColor: COLORS.mintLight, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  ccText: { fontSize: 14, fontWeight: '800', color: COLORS.brandDark },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginVertical: 14 },
  otpBox: { flex: 1, height: 52, borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 12, fontSize: 20, fontWeight: '800', color: COLORS.brandDark, backgroundColor: COLORS.surfaceBg },
  otpBoxFilled: { borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintLight },
  errorBox: { marginTop: 10, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, padding: 10 },
  errorText: { fontSize: 12, fontWeight: '600', color: COLORS.redText },
  successBox: { marginTop: 10, backgroundColor: COLORS.mintLight, borderWidth: 1, borderColor: COLORS.mintBorder, borderRadius: 10, padding: 10 },
  successText: { fontSize: 12, fontWeight: '700', color: COLORS.brandPrimary },
  primaryBtn: { backgroundColor: COLORS.brandPrimary, borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
  primaryBtnText: { color: COLORS.brandDark, fontSize: 14, fontWeight: '800' },
  secondaryBtn: { borderWidth: 1.5, borderColor: COLORS.mintBorder, borderRadius: 16, paddingVertical: 13, alignItems: 'center', marginTop: 10 },
  secondaryBtnText: { color: COLORS.brandDark, fontSize: 13, fontWeight: '700' },
  altRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  link: { fontSize: 12, fontWeight: '700', color: COLORS.brandSecondary },
  rowGap: { flexDirection: 'row', gap: 8 },
  locWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 7, backgroundColor: COLORS.surfaceBg },
  chipActive: { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.brandDark, fontWeight: '800' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginVertical: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.border },
  dotActive: { width: 22, backgroundColor: COLORS.brandPrimary },
});
