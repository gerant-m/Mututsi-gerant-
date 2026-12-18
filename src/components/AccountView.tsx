import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Crown, KeyRound, LogOut, PhoneCall, Shield, UserCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Narrator, PublicUser, SiteSettings, TitleItem } from '../types/cinema';
import { PWAInstallButton } from './PWAInstallButton';
import { TitleCard } from './TitleCard';

interface AccountViewProps {
  user: PublicUser | null;
  adminSetupRequired: boolean;
  passcodeLoginEnabled: boolean;
  settings: SiteSettings;
  titles: TitleItem[];
  narrators: Narrator[];
  onAuthenticated: (user: PublicUser, token?: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenAdminStudio: () => void;
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onToggleMyList: (titleId: string) => void;
  onBack?: () => void;
  vipFocused?: boolean;
}

function buildMomoTelHref(momoCode?: string, priceText?: string): string | null {
  const cleaned = (momoCode || '').replace(/\s+/g, '');
  if (!cleaned || !/^[0-9*#]+$/.test(cleaned)) return null;
  const amountDigits = (priceText || '').replace(/[^\d]/g, '');

  let ussd = '';
  if (/^07\d{8}$/.test(cleaned)) {
    ussd = `*182*1*1*${cleaned}${amountDigits ? `*${amountDigits}` : ''}#`;
  } else if (/^2507\d{8}$/.test(cleaned)) {
    ussd = `*182*1*1*0${cleaned.slice(3)}${amountDigits ? `*${amountDigits}` : ''}#`;
  } else if (cleaned.startsWith('*')) {
    const base = cleaned.endsWith('#') ? cleaned.slice(0, -1) : cleaned;
    ussd =
      /^\*182\*8\*1\*\d+$/.test(base) && amountDigits
        ? `${base}*${amountDigits}#`
        : `${base}#`;
  } else if (/^\d{4,8}$/.test(cleaned)) {
    ussd = `*182*8*1*${cleaned}${amountDigits ? `*${amountDigits}` : ''}#`;
  } else {
    return null;
  }

  if (!/^[0-9*#]+$/.test(ussd)) return null;
  return `tel:${ussd.replace(/#/g, '%23')}`;
}

export const AccountView: React.FC<AccountViewProps> = ({
  user,
  adminSetupRequired,
  passcodeLoginEnabled,
  settings,
  titles,
  narrators,
  onAuthenticated,
  onLogout,
  onOpenAdminStudio,
  onSelectTitle,
  onPlayTitle,
  onToggleMyList,
  onBack,
  vipFocused = false,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset' | 'admin-claim' | 'passcode'>(
    adminSetupRequired ? 'admin-claim' : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // VIP Request State
  const [vipPlan, setVipPlan] = useState<'monthly' | 'annual'>('monthly');
  const [paymentRef, setPaymentRef] = useState('');
  const [vipNotes, setVipNotes] = useState('');
  const [vipMessage, setVipMessage] = useState<string | null>(null);
  const [copiedMomo, setCopiedMomo] = useState(false);

  useEffect(() => {
    if (!vipFocused || !user) return;
    const el = document.getElementById('vip-upgrade');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [vipFocused, user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ user: PublicUser; token?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await onAuthenticated(res.user, res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ user: PublicUser; token?: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      await onAuthenticated(res.user, res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ user: PublicUser; token?: string }>('/api/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      await onAuthenticated(res.user, res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ user: PublicUser; token?: string }>('/api/auth/admin/passcode', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      await onAuthenticated(res.user, res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin passcode.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async () => {
    setBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setAuthInfo(res.message);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to request code.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code: resetCode, newPassword: password }),
      });
      setAuthInfo('Password updated. You can now sign in.');
      setAuthTab('login');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setBusy(false);
    }
  };

  const submitVipRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentRef.trim()) return;
    setBusy(true);
    setVipMessage(null);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/vip/request', {
        method: 'POST',
        body: JSON.stringify({ plan: vipPlan, paymentReference: paymentRef.trim(), notes: vipNotes.trim() }),
      });
      await onAuthenticated(res.user);
      setPaymentRef('');
      setVipNotes('');
      setVipMessage('VIP membership request submitted! An administrator will review your payment reference shortly.');
    } catch (err) {
      setVipMessage(err instanceof Error ? err.message : 'Unable to submit VIP request.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#080808] pt-24 pb-24 px-4 sm:px-8">
        <div className="mx-auto max-w-md space-y-4">
          {onBack && (
            <div className="text-center">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D6B46A] hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Subira aho wari uri</span>
              </button>
            </div>
          )}
          <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 sm:p-8 space-y-6">
            <div className="space-y-1 text-center">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D6B46A] uppercase">
                MY KEGA
              </p>
              <h1 className="font-display text-2xl font-extrabold text-white">
                Sign In to KEGAFILMS.NET
              </h1>
              <p className="text-xs text-zinc-400">
                Sync My List, Continue Watching, VIP Access, and Admin Studio.
              </p>
            </div>

          <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#09090C] p-1">
            <button
              type="button"
              onClick={() => setAuthTab('login')}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                authTab === 'login' ? 'bg-[#E50914] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('register')}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                authTab === 'register' ? 'bg-[#E50914] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
            {adminSetupRequired && (
              <button
                type="button"
                onClick={() => setAuthTab('admin-claim')}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                  authTab === 'admin-claim' ? 'bg-[#D6B46A] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Admin Setup
              </button>
            )}
            {passcodeLoginEnabled && (
              <button
                type="button"
                onClick={() => setAuthTab('passcode')}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                  authTab === 'passcode' ? 'bg-[#D6B46A] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Passcode
              </button>
            )}
          </div>

          {authError && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {authError}
            </div>
          )}
          {authInfo && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
              {authInfo}
            </div>
          )}

          {authTab === 'login' && (
            <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white hover:bg-[#c80812] disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('reset')}
                className="w-full text-center text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Forgot password?
              </button>
            </form>
          )}

          {authTab === 'register' && (
            <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Password (6+ characters)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white hover:bg-[#c80812] disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          )}

          {authTab === 'admin-claim' && adminSetupRequired && (
            <form onSubmit={(e) => void handleAdminClaim(e)} className="space-y-4">
              <p className="text-xs text-zinc-300">
                First-time setup: claim the administrator account for KEGAFILMS.NET.
              </p>
              <input
                type="text"
                required
                placeholder="Admin Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              <input
                type="email"
                required
                placeholder="Admin Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Strong Password (8+ chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-lg bg-[#D6B46A] text-sm font-bold text-black hover:bg-[#c5a155] cursor-pointer"
              >
                Claim Admin Account
              </button>
            </form>
          )}

          {authTab === 'passcode' && passcodeLoginEnabled && (
            <form onSubmit={(e) => void handlePasscodeLogin(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Server Admin Passcode</label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#D6B46A] text-sm font-bold text-black hover:bg-[#c5a155] cursor-pointer"
              >
                <KeyRound className="h-4 w-4" />
                <span>Unlock Admin Access</span>
              </button>
            </form>
          )}

          {authTab === 'reset' && (
            <form onSubmit={(e) => void handleReset(e)} className="space-y-4">
              <input
                type="email"
                required
                placeholder="Account Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              <button
                type="button"
                onClick={() => void handleForgot()}
                className="h-9 w-full rounded-lg border border-white/15 bg-white/[0.04] text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                Request 6-Digit Reset Code
              </button>
              <input
                type="text"
                required
                placeholder="6-Digit Code"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="New Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white cursor-pointer"
              >
                Reset Password
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('login')}
                className="w-full text-center text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Back to Sign In
              </button>
            </form>
          )}
          </div>
        </div>
      </div>
    );
  }

  const myListIds = Array.isArray(user.myList) ? user.myList : [];
  const watchLaterIds = Array.isArray(user.watchLater) ? user.watchLater : [];
  const savedTitles = titles.filter((t) => myListIds.includes(t.id));
  const watchLaterTitles = titles.filter((t) => watchLaterIds.includes(t.id));

  return (
    <div className="min-h-screen bg-[#080808] pt-24 pb-24">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-10">
        {/* Profile Header */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 sm:p-8">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-400">
              <span className="inline-flex items-center gap-1 text-[#D6B46A]">
                <UserCheck className="h-3.5 w-3.5" />
                {user.role === 'admin' ? 'Administrator' : 'Member'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                VIP: <strong className="text-white uppercase">{user.vipStatus}</strong>
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {user.name}
            </h1>
            <p className="text-sm text-zinc-400">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton compact />
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={onOpenAdminStudio}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#E50914] px-5 text-sm font-semibold text-white hover:bg-[#c80812] cursor-pointer"
              >
                <Shield className="h-4 w-4" />
                <span>Open Admin Studio</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-sm font-medium text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>

        {/* VIP Membership Section */}
        <section
          id="vip-upgrade"
          className="scroll-mt-24 grid grid-cols-1 gap-6 rounded-2xl border border-[#D6B46A]/25 bg-[#121216] p-6 sm:p-8 lg:grid-cols-12"
        >
          <div className="space-y-3 lg:col-span-6">
            <div className="flex items-center gap-2 text-[#D6B46A]">
              <Crown className="h-5 w-5" />
              <span className="text-xs font-semibold tracking-wider uppercase">KEGAFILMS VIP</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {user.vipStatus === 'active'
                ? 'Your VIP Access is Active'
                : user.vipStatus === 'pending'
                  ? 'VIP Request Pending Review'
                  : 'Upgrade to VIP Membership'}
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {settings?.vipNoticeText ||
                'VIP membership unlocks exclusive Kinyarwanda Agasobanuye premieres, VIP series seasons, and 1080p / 480p access.'}
            </p>
            {settings?.whatsappUrl && (
              <a
                href={settings.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
              >
                Message WhatsApp Support for Instant VIP Activation
              </a>
            )}
          </div>

          {user.vipStatus !== 'active' && (
            <form onSubmit={(e) => void submitVipRequest(e)} className="space-y-3 lg:col-span-6">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setVipPlan('monthly')}
                  className={`rounded-xl border p-3 text-left cursor-pointer ${
                    vipPlan === 'monthly'
                      ? 'border-[#D6B46A] bg-[#D6B46A]/10 text-white'
                      : 'border-white/10 bg-[#0A0A0D] text-zinc-400'
                  }`}
                >
                  <p className="text-xs font-semibold">
                    Monthly Plan{settings?.vipMonthlyPrice ? ` · ${settings.vipMonthlyPrice}` : ''}
                  </p>
                  <p className="text-[11px] text-zinc-400">30 Days Full VIP</p>
                </button>
                <button
                  type="button"
                  onClick={() => setVipPlan('annual')}
                  className={`rounded-xl border p-3 text-left cursor-pointer ${
                    vipPlan === 'annual'
                      ? 'border-[#D6B46A] bg-[#D6B46A]/10 text-white'
                      : 'border-white/10 bg-[#0A0A0D] text-zinc-400'
                  }`}
                >
                  <p className="text-xs font-semibold">
                    Annual Plan{settings?.vipAnnualPrice ? ` · ${settings.vipAnnualPrice}` : ''}
                  </p>
                  <p className="text-[11px] text-zinc-400">365 Days Full VIP</p>
                </button>
              </div>
              {(settings?.vipMomoCode || settings?.vipMomoName) && (
                <div className="rounded-xl border border-[#D6B46A]/30 bg-[#0A0A0D] p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#D6B46A]">
                      Pay via MTN MoMo / Mobile Money
                    </span>
                    {settings?.vipMomoCode && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const selectedPrice =
                            vipPlan === 'monthly' ? settings.vipMonthlyPrice : settings.vipAnnualPrice;
                          const momoHref = buildMomoTelHref(settings.vipMomoCode, selectedPrice);
                          return momoHref ? (
                            <a
                              href={momoHref}
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-amber-400 px-2.5 text-[11px] font-bold text-black hover:bg-amber-300"
                            >
                              <PhoneCall className="h-3 w-3" />
                              <span>Wishyure MoMo Ako Kanya</span>
                            </a>
                          ) : null;
                        })()}
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(settings.vipMomoCode || '').then(() => {
                              setCopiedMomo(true);
                              window.setTimeout(() => setCopiedMomo(false), 2000);
                            });
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-medium text-white hover:bg-white/10 cursor-pointer"
                        >
                          {copiedMomo ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                  {settings?.vipMomoCode && (
                    <p className="font-mono text-sm font-bold text-white select-all">
                      {settings.vipMomoCode}
                    </p>
                  )}
                  <p className="text-zinc-400">
                    {settings?.vipMomoName ? `Account: ${settings.vipMomoName}` : ''}
                    {settings?.vipMomoName &&
                    ((vipPlan === 'monthly' && settings?.vipMonthlyPrice) ||
                      (vipPlan === 'annual' && settings?.vipAnnualPrice))
                      ? ' · '
                      : ''}
                    {vipPlan === 'monthly' && settings?.vipMonthlyPrice
                      ? `Amount: ${settings.vipMonthlyPrice}`
                      : vipPlan === 'annual' && settings?.vipAnnualPrice
                        ? `Amount: ${settings.vipAnnualPrice}`
                        : ''}
                  </p>
                </div>
              )}
              <input
                type="text"
                required
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="MoMo Transaction ID or Payment Reference"
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              <input
                type="text"
                value={vipNotes}
                onChange={(e) => setVipNotes(e.target.value)}
                placeholder="Phone number / notes (optional)"
                className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white"
              />
              {vipMessage && <p className="text-xs text-[#D6B46A]">{vipMessage}</p>}
              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-lg bg-[#D6B46A] text-sm font-bold text-black hover:bg-[#c5a155] cursor-pointer"
              >
                Submit VIP Request
              </button>
            </form>
          )}
        </section>

        {/* My List */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">
            My List ({savedTitles.length})
          </h2>
          {savedTitles.length === 0 ? (
            <p className="text-sm text-zinc-400">Save movies or series to build your personal watchlist.</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {savedTitles.map((item) => (
                <TitleCard
                  key={item.id}
                  title={item}
                  narrator={narrators.find((n) => n.id === item.narratorId)}
                  inMyList
                  onSelect={onSelectTitle}
                  onPlay={onPlayTitle}
                  onToggleMyList={onToggleMyList}
                />
              ))}
            </div>
          )}
        </section>

        {/* Watch Later */}
        {watchLaterTitles.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">
              Watch Later ({watchLaterTitles.length})
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {watchLaterTitles.map((item) => (
                <TitleCard
                  key={item.id}
                  title={item}
                  narrator={narrators.find((n) => n.id === item.narratorId)}
                  inMyList={myListIds.includes(item.id)}
                  onSelect={onSelectTitle}
                  onPlay={onPlayTitle}
                  onToggleMyList={onToggleMyList}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
