import React, { useState } from 'react';
import { ShieldCheck, Lock, UserCheck, Eye, EyeOff, ArrowRight, AlertCircle, Loader2 } from 'lucide-react';
import { RpmLogo } from '../components/brand/RpmLogo';
import { authenticateAdminById, type AdminSession } from '../services/apiClient';

interface AdminLoginPageProps {
  onSuccess: (session: AdminSession) => void;
}

export function AdminLoginPage({ onSuccess }: AdminLoginPageProps) {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminId.trim() || !password) {
      setError('Please enter both your unique Admin User ID and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const session = await authenticateAdminById(adminId, password);
      onSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify admin credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center p-4 sm:p-6">
      <div className="rpm-dialog-surface w-full max-w-4xl overflow-hidden rounded-3xl grid grid-cols-1 lg:grid-cols-12">
        {/* Left Emerald Brand Panel */}
        <div className="lg:col-span-5 rpm-dialog-header p-8 sm:p-10 text-white flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <RpmLogo variant="dark" size="md" subtitle="ADMIN CONTROL CENTRE" />
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#BA9F71]/20 border border-[#BA9F71]/40 px-3 py-1 text-[11px] font-bold text-[#E6D9BF]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#BA9F71]" /> Role-Based Access &amp; JWT Auth
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                RPM Operations &amp; Marketplace Admin
              </h1>
              <p className="text-xs sm:text-sm text-[#E6D9BF]/80 leading-relaxed">
                Sign in with your assigned unique Admin User ID and password to manage verified experts, customer bookings, payouts, disputes, and analytics across all RPM apps.
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-2xl bg-white/8 border border-white/15 p-4 text-[11px] text-[#E6D9BF]/90">
            <div className="font-bold text-[#BA9F71] uppercase tracking-wider text-[10px]">
              Connected Ecosystem
            </div>
            <div>• Customer Booking Website &amp; Customer Mobile App</div>
            <div>• Expertise Mobile App &amp; Verification Queue</div>
            <div>• Shared Real-Time Backend &amp; Audit Logs</div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-7 p-8 sm:p-10 bg-white flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-6">
            <div>
              <h2 className="font-display text-2xl font-extrabold text-[#0E0C09]">Admin Sign In</h2>
              <p className="text-xs text-slate-500 mt-1">
                Authorized personnel only. All sign-ins are logged in the platform audit trail.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0E0C09] mb-1.5">
                  Unique Admin User ID
                </label>
                <div className="relative">
                  <UserCheck className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#80632F]" />
                  <input
                    type="text"
                    autoComplete="username"
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder="Enter your Admin User ID"
                    className="w-full rounded-xl border border-[#DDCDAF] bg-[#F7F3EC] py-2.5 pl-10 pr-4 text-sm font-semibold text-[#14120E] placeholder:text-slate-400 focus:border-[#BA9F71] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0E0C09] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#80632F]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your admin password"
                    className="w-full rounded-xl border border-[#DDCDAF] bg-[#F7F3EC] py-2.5 pl-10 pr-10 text-sm text-[#14120E] placeholder:text-slate-400 focus:border-[#BA9F71] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0E0C09] cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#BA9F71] py-3 text-sm font-extrabold text-[#0E0C09] shadow-[0_8px_20px_rgba(0,201,154,0.28)] hover:bg-[#80632F] disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Verifying Credentials...
                  </>
                ) : (
                  <>
                    Sign In to Admin Panel <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
