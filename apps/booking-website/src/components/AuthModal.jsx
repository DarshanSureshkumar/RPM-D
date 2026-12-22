import React, { useState, useRef, useEffect } from 'react';
import { Phone, Mail, CheckCircle2, Loader2 } from 'lucide-react';
import { Modal } from './Modal';
import { api, saveSession } from '../services/apiClient';

export function AuthModal({ open, onClose, onSuccess, defaultLocality = 'Adyar' }) {
  const [mode, setMode] = useState('otp'); // 'otp' | 'email' | 'register'
  const [step, setStep] = useState('phone'); // 'phone' | 'verify'
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '']);
  const otpRefs = useRef([]);
  const [cooldown, setCooldown] = useState(0);

  const [email, setEmail] = useState('karthik.s@gmail.com');
  const [password, setPassword] = useState('123456');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleRequestOtp = async (e) => {
    e?.preventDefault();
    const cleaned = mobile.replace(/[^\d]/g, '');
    if (!/^\d{10}$/.test(cleaned)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/v1/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ countryCode, mobileNumber: cleaned }),
      });
      setInfo(res.message || 'OTP sent successfully.');
      setOtp(['', '', '', '', '']);
      setCooldown(30);
      setStep('verify');
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
    } catch (err) {
      setError(err.message || 'Could not send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (idx, val) => {
    const digits = val.replace(/[^\d]/g, '');
    setError('');
    if (digits.length > 1) {
      const next = ['', '', '', '', ''];
      for (let i = 0; i < 5; i += 1) next[i] = digits[i] || '';
      setOtp(next);
      otpRefs.current[Math.min(digits.length, 4)]?.focus();
      return;
    }
    const copy = [...otp];
    copy[idx] = digits;
    setOtp(copy);
    if (digits && idx < 4) otpRefs.current[idx + 1]?.focus();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const code = otp.join('');
    if (!/^\d{5}$/.test(code)) {
      setError('Please enter all 5 digits of the OTP.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/v1/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          countryCode,
          mobileNumber: mobile.replace(/[^\d]/g, ''),
          otp: code,
          name: name.trim() || undefined,
          city: 'Chennai',
          locality: defaultLocality,
        }),
      });
      saveSession(res.accessToken, res.user);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email and password (min 6 chars).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, role: 'CUSTOMER' }),
      });
      saveSession(res.accessToken, res.user);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err.message || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || password.length < 6) {
      setError('Enter your full name, valid email, and password (min 6 chars).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: regPhone.trim() || '+91 98400 00000',
          password,
          locality: defaultLocality,
          city: 'Chennai',
          role: 'CUSTOMER',
        }),
      });
      saveSession(res.accessToken, res.user);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Sign In / Register on RPM" subtitle="Shared JWT customer session synced with the RPM Customer App" maxWidth="max-w-md">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F5EEE2] p-1 border border-[#DDCDAF]">
          <button
            type="button"
            onClick={() => { setMode('otp'); setError(''); }}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 font-bold cursor-pointer ${mode === 'otp' ? 'bg-[#14120E] text-white' : 'text-[#14120E]'}`}
          >
            <Phone className="h-3.5 w-3.5" /> SMS OTP
          </button>
          <button
            type="button"
            onClick={() => { setMode('email'); setError(''); }}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 font-bold cursor-pointer ${mode === 'email' ? 'bg-[#14120E] text-white' : 'text-[#14120E]'}`}
          >
            <Mail className="h-3.5 w-3.5" /> Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 font-bold cursor-pointer ${mode === 'register' ? 'bg-[#14120E] text-white' : 'text-[#14120E]'}`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Register
          </button>
        </div>

        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 font-semibold text-rose-700">{error}</div>}
        {info && mode === 'otp' && step === 'verify' && (
          <div className="inline-flex w-full items-center gap-1.5 rounded-xl border border-[#DDCDAF] bg-[#F5EEE2] p-2.5 font-semibold text-[#14120E]">
            <CheckCircle2 className="h-4 w-4 text-[#BA9F71]" /> {info}
          </div>
        )}

        {mode === 'otp' && step === 'phone' && (
          <form onSubmit={handleRequestOtp} className="space-y-3">
            <div>
              <label className="font-bold text-[#14120E]">Mobile Number *</label>
              <div className="mt-1 flex gap-2">
                <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="rounded-xl border border-[#DDCDAF] bg-[#F7F3EC] px-2.5 py-2 font-bold text-[#14120E]">
                  <option value="+91">+91</option>
                  <option value="+1">+1</option>
                  <option value="+44">+44</option>
                  <option value="+971">+971</option>
                </select>
                <input
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                  placeholder="10-digit mobile number"
                  className="flex-1 rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="font-bold text-[#14120E]">Full Name (Optional for new customers)</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Karthik Subramanian" className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm" />
            </div>
            <button type="submit" disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#BA9F71] py-2.5 font-extrabold text-[#14120E] hover:bg-[#80632F] cursor-pointer">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Send 5-Digit OTP
            </button>
          </form>
        )}

        {mode === 'otp' && step === 'verify' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="text-center text-slate-600">
              Enter the 5-digit OTP sent to <strong className="text-[#14120E]">{countryCode} {mobile}</strong>
            </div>
            <div className="flex justify-center gap-2.5">
              {otp.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => { otpRefs.current[i] = el; }}
                  value={d}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !otp[i] && i > 0) otpRefs.current[i - 1]?.focus();
                  }}
                  maxLength={5}
                  className="h-12 w-12 rounded-xl border-2 border-[#DDCDAF] bg-[#F7F3EC] text-center text-lg font-extrabold text-[#14120E] focus:border-[#BA9F71] focus:outline-none"
                />
              ))}
            </div>
            <button type="submit" disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#BA9F71] py-2.5 font-extrabold text-[#14120E] cursor-pointer">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Verify OTP & Sign In
            </button>
            <div className="flex justify-between text-[11px] font-bold text-[#80632F]">
              <button type="button" disabled={cooldown > 0} onClick={handleRequestOtp} className="disabled:opacity-40 cursor-pointer">
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
              </button>
              <button type="button" onClick={() => setStep('phone')} className="cursor-pointer">
                Change Mobile Number
              </button>
            </div>
          </form>
        )}

        {mode === 'email' && (
          <form onSubmit={handleEmailLogin} className="space-y-3">
            <div>
              <label className="font-bold text-[#14120E]">Email Address</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="font-bold text-[#14120E]">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm" />
            </div>
            <button type="submit" disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#BA9F71] py-2.5 font-extrabold text-[#14120E] cursor-pointer">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Sign In
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label className="font-bold text-[#14120E]">Full Name</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Karthik Subramanian" className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="font-bold text-[#14120E]">Email Address</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="font-bold text-[#14120E]">Mobile Number</label>
              <input type="tel" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="+91 98400 00000" className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="font-bold text-[#14120E]">Password (min 6 chars)</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9E0D0] bg-[#F7F3EC] px-3 py-2 text-sm" />
            </div>
            <button type="submit" disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#BA9F71] py-2.5 font-extrabold text-[#14120E] cursor-pointer">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Create Account &amp; Sign In
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
}
