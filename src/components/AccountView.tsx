import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Crown,
  KeyRound,
  LogOut,
  Minus,
  PhoneCall,
  Play,
  Shield,
  UserCheck,
} from 'lucide-react';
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

function formatExpiryDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getInitials(name?: string): string {
  const parts = (name || 'KF').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'KF').slice(0, 2).toUpperCase();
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
  const [showAuthModalOnVip, setShowAuthModalOnVip] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // VIP Request State
  const [vipPlan, setVipPlan] = useState<'monthly' | 'annual'>('annual');
  const [paymentRef, setPaymentRef] = useState('');
  const [vipNotes, setVipNotes] = useState('');
  const [vipMessage, setVipMessage] = useState<string | null>(null);
  const [vipIsError, setVipIsError] = useState(false);
  const [copiedMomo, setCopiedMomo] = useState(false);

  const vipTitles = useMemo(
    () => titles.filter((t) => t.accessTier === 'vip'),
    [titles]
  );

  const selectedPrice =
    vipPlan === 'monthly' ? settings?.vipMonthlyPrice : settings?.vipAnnualPrice;
  const momoHref = buildMomoTelHref(settings?.vipMomoCode, selectedPrice);
  const expiryLabel = formatExpiryDate(user?.vipExpiresAt);

  useEffect(() => {
    if (!vipFocused || !user) return;
    const el = document.getElementById('vip-upgrade');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [vipFocused, user]);

  useEffect(() => {
    if (user) {
      setShowAuthModalOnVip(false);
    }
  }, [user]);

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
    setVipIsError(false);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/vip/request', {
        method: 'POST',
        body: JSON.stringify({
          plan: vipPlan,
          paymentReference: paymentRef.trim(),
          notes: vipNotes.trim(),
        }),
      });
      await onAuthenticated(res.user);
      setPaymentRef('');
      setVipNotes('');
      setVipMessage('Ubusabe bwa VIP bwoherejwe! Admin agiye gusuzuma ubwishyu bwawe vuba.');
    } catch (err) {
      setVipIsError(true);
      setVipMessage(err instanceof Error ? err.message : 'Unable to submit VIP request.');
    } finally {
      setBusy(false);
    }
  };

  const renderAuthCard = (compact = false) => (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-[#0E0E12] ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      } space-y-5`}
    >
      <div className="space-y-1 text-center">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-[#DFB76C] uppercase">
          KEGAFILMS Account
        </p>
        <h2 className="font-display text-2xl font-bold text-white" style={{ textWrap: 'balance' }}>
          Injira kuri konti yawe
        </h2>
        <p className="text-xs text-zinc-400">
          Bika My List, Komeza Kureba, VIP Access, na Admin Studio.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-[#070709] p-1">
        <button
          type="button"
          onClick={() => setAuthTab('login')}
          className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            authTab === 'login' ? 'bg-[#E50914] text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => setAuthTab('register')}
          className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            authTab === 'register' ? 'bg-[#E50914] text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Create Account
        </button>
        {adminSetupRequired && (
          <button
            type="button"
            onClick={() => setAuthTab('admin-claim')}
            className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              authTab === 'admin-claim' ? 'bg-[#DFB76C] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Admin Setup
          </button>
        )}
        {passcodeLoginEnabled && (
          <button
            type="button"
            onClick={() => setAuthTab('passcode')}
            className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              authTab === 'passcode' ? 'bg-[#DFB76C] text-black' : 'text-zinc-400 hover:text-white'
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
        <form onSubmit={(e) => void handleLogin(e)} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#E50914] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white transition-colors hover:bg-[#c80812] disabled:opacity-50 cursor-pointer"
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
        <form onSubmit={(e) => void handleRegister(e)} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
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
              className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white transition-colors hover:bg-[#c80812] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Creating account...' : 'Create Account'}
          </button>
        </form>
      )}

      {authTab === 'admin-claim' && adminSetupRequired && (
        <form onSubmit={(e) => void handleAdminClaim(e)} className="space-y-3.5">
          <p className="text-xs text-zinc-300">
            First-time setup: claim the administrator account for KEGAFILMS.NET.
          </p>
          <input
            type="text"
            required
            placeholder="Admin Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white"
          />
          <input
            type="email"
            required
            placeholder="Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Strong Password (8+ chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-lg bg-[#DFB76C] text-sm font-bold text-black hover:bg-[#c9a156] cursor-pointer"
          >
            Claim Admin Account
          </button>
        </form>
      )}

      {authTab === 'passcode' && passcodeLoginEnabled && (
        <form onSubmit={(e) => void handlePasscodeLogin(e)} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Server Admin Passcode</label>
            <input
              type="password"
              required
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#DFB76C] text-sm font-bold text-black hover:bg-[#c9a156] cursor-pointer"
          >
            <KeyRound className="h-4 w-4" />
            <span>Unlock Admin Access</span>
          </button>
        </form>
      )}

      {authTab === 'reset' && (
        <form onSubmit={(e) => void handleReset(e)} className="space-y-3.5">
          <input
            type="email"
            required
            placeholder="Account Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white"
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
            className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="New Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white"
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
  );

  // If on /account (not /vip) and signed out, show crisp auth card directly
  if (!user && !vipFocused) {
    return (
      <div className="min-h-screen bg-[#070709] pt-24 pb-24 px-4 sm:px-8">
        <div className="mx-auto max-w-md space-y-5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Subira aho wari uri</span>
            </button>
          )}
          {renderAuthCard(false)}
        </div>
      </div>
    );
  }

  const myListIds = Array.isArray(user?.myList) ? user.myList : [];
  const watchLaterIds = Array.isArray(user?.watchLater) ? user.watchLater : [];
  const savedTitles = titles.filter((t) => myListIds.includes(t.id));
  const watchLaterTitles = titles.filter((t) => watchLaterIds.includes(t.id));

  const comparisonRows = [
    {
      label: 'Public Agasobanuye catalog',
      free: 'Full access',
      monthly: 'Full access',
      annual: 'Full access',
    },
    {
      label: 'VIP premieres & full series seasons',
      free: false,
      monthly: true,
      annual: true,
    },
    {
      label: 'Streaming quality options',
      free: 'Standard',
      monthly: '1080p HD / 480p',
      annual: '1080p HD / 480p',
    },
    {
      label: 'Fast Cloudflare R2 direct streaming',
      free: true,
      monthly: true,
      annual: true,
    },
    {
      label: 'VIP duration',
      free: '—',
      monthly: '30 days',
      annual: '365 days',
    },
  ];

  const scrollToCheckout = () => {
    const el = document.getElementById('vip-checkout');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToVipCatalog = () => {
    const el = document.getElementById('vip-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#070709] pt-20 sm:pt-24 pb-24">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-12 space-y-12">
        {/* Back button */}
        {onBack && (
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Subira ahabanza</span>
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => {
                  setShowAuthModalOnVip(true);
                  scrollToCheckout();
                }}
                className="text-xs font-semibold text-[#DFB76C] hover:underline cursor-pointer whitespace-nowrap"
              >
                Sign In / Create Account
              </button>
            )}
          </div>
        )}

        {/* Signed-in Member Identity Strip */}
        {user && (
          <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-white/[0.08] pb-8">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E50914] to-[#7A070D] font-display text-lg font-extrabold text-white">
                {getInitials(user.name)}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1 text-[#DFB76C] font-medium">
                    <UserCheck className="h-3.5 w-3.5" />
                    {user.role === 'admin' ? 'Administrator' : 'Member'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    VIP:{' '}
                    <strong className="text-white">
                      {user.vipStatus === 'active'
                        ? 'Active'
                        : user.vipStatus === 'pending'
                          ? 'Pending Review'
                          : 'Free Tier'}
                    </strong>
                  </span>
                  {user.vipStatus === 'active' && expiryLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Until {expiryLabel}</span>
                    </>
                  )}
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white truncate">
                  {user.name}
                </h1>
                <p className="text-xs sm:text-sm text-zinc-400 truncate">{user.email}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-6 text-left">
                <div>
                  <p className="text-[11px] text-zinc-500">My List</p>
                  <p className="font-display text-xl font-bold text-white tabular-nums">
                    {savedTitles.length}
                  </p>
                </div>
                <div className="h-8 w-px bg-white/[0.08]" aria-hidden="true" />
                <div>
                  <p className="text-[11px] text-zinc-500">Watch Later</p>
                  <p className="font-display text-xl font-bold text-white tabular-nums">
                    {watchLaterTitles.length}
                  </p>
                </div>
                <div className="h-8 w-px bg-white/[0.08]" aria-hidden="true" />
                <div>
                  <p className="text-[11px] text-zinc-500">VIP Titles</p>
                  <p className="font-display text-xl font-bold text-[#DFB76C] tabular-nums">
                    {vipTitles.length}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <PWAInstallButton compact />
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={onOpenAdminStudio}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#E50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80812] whitespace-nowrap cursor-pointer"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>Admin Studio</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-4 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Netflix-Style VIP Dashboard Hero */}
        <section id="vip-upgrade" className="scroll-mt-24 space-y-10">
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-6 sm:p-10 lg:p-12">
            {/* Subtle cinematic lighting accent */}
            <div
              className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full opacity-25 blur-3xl"
              style={{
                background:
                  user?.vipStatus === 'active'
                    ? 'radial-gradient(circle, #DFB76C 0%, transparent 70%)'
                    : 'radial-gradient(circle, #E50914 0%, transparent 70%)',
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full opacity-15 blur-3xl"
              style={{ background: 'radial-gradient(circle, #DFB76C 0%, transparent 70%)' }}
              aria-hidden="true"
            />

            <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#DFB76C] font-semibold tracking-[0.14em] uppercase">
                  <Crown className="h-4 w-4" />
                  <span>KEGAFILMS VIP Membership</span>
                </div>

                <h2
                  className="font-display font-extrabold text-white leading-[1.08] tracking-tight"
                  style={{ fontSize: 'clamp(1.85rem, 3.8vw, 3.1rem)', textWrap: 'balance' }}
                >
                  {user?.vipStatus === 'active'
                    ? 'Your VIP Access is Active'
                    : user?.vipStatus === 'pending'
                      ? 'Ubusabe bwa VIP Burimo Gusuzumwa'
                      : 'Reba Filime Zose za VIP Nta Mipaka'}
                </h2>

                <p className="max-w-xl text-sm sm:text-base text-zinc-300 leading-relaxed">
                  {settings?.vipNoticeText ||
                    'Fungura filime nshya za Agasobanuye, seasons zose za series, na streaming yihuta ya 1080p HD / 480p Data Saver kuri telephone cyangwa mudasobwa.'}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                  <span className="tabular-nums">{vipTitles.length} VIP titles in catalog</span>
                  <span aria-hidden="true">·</span>
                  <span>1080p HD &amp; 480p Data Saver</span>
                  <span aria-hidden="true">·</span>
                  <span>MTN MoMo Instant Request</span>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {user?.vipStatus === 'active' ? (
                    <button
                      type="button"
                      onClick={scrollToVipCatalog}
                      className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#E50914] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#c80812] whitespace-nowrap cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-white" />
                      <span>Reba Filime za VIP</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={scrollToCheckout}
                      className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#E50914] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#c80812] whitespace-nowrap cursor-pointer"
                    >
                      <span>Hitamo Plan ya VIP</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}

                  {settings?.whatsappUrl && (
                    <a
                      href={settings.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-5 text-sm font-medium text-white transition-colors hover:bg-white/[0.09] whitespace-nowrap"
                    >
                      <span>WhatsApp Support</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Right-side Netflix Membership Pass */}
              <div className="lg:col-span-5">
                <div className="rounded-xl border border-[#DFB76C]/30 bg-gradient-to-br from-[#16151B] via-[#101014] to-[#0A0A0D] p-6 space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-medium tracking-[0.14em] text-[#DFB76C] uppercase">
                        Membership Pass
                      </p>
                      <p className="mt-1 font-display text-xl font-bold text-white">
                        {user?.vipStatus === 'active'
                          ? user.vipPlan === 'annual'
                            ? 'VIP Annual'
                            : 'VIP Monthly'
                          : vipPlan === 'annual'
                            ? 'VIP Annual'
                            : 'VIP Monthly'}
                      </p>
                    </div>
                    <Crown className="h-6 w-6 text-[#DFB76C] shrink-0" />
                  </div>

                  <div className="border-t border-white/[0.08] pt-4 grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-zinc-500">Status</p>
                      <p className="mt-0.5 font-semibold text-white">
                        {user?.vipStatus === 'active'
                          ? 'Active'
                          : user?.vipStatus === 'pending'
                            ? 'Pending Review'
                            : 'Ready to Activate'}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">
                        {user?.vipStatus === 'active' ? 'Expires' : 'Duration'}
                      </p>
                      <p className="mt-0.5 font-semibold text-white tabular-nums">
                        {user?.vipStatus === 'active'
                          ? expiryLabel || 'Active'
                          : vipPlan === 'annual'
                            ? '365 Days'
                            : '30 Days'}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">Price</p>
                      <p className="mt-0.5 font-semibold text-[#DFB76C] tabular-nums">
                        {selectedPrice || 'Baza kuri WhatsApp'}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">Quality</p>
                      <p className="mt-0.5 font-semibold text-white">1080p HD / 480p</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Netflix-Style Plan Cards */}
          <div className="space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                Hitamo Plan Ikwerekeye
              </h3>
              <p className="text-xs sm:text-sm text-zinc-400">
                Nta mafaranga y&apos;inyongera — wishyura gusa igihe ushaka ukoresheje MTN MoMo.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {/* Free Plan */}
              <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0E0E12] p-6 space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-zinc-400">For casual viewers</p>
                  <div>
                    <h4 className="font-display text-xl font-bold text-white">Free Member</h4>
                    <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                      0 RWF
                    </p>
                  </div>
                  <div className="border-t border-white/[0.07] pt-4 space-y-2.5 text-xs text-zinc-300">
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      <span>All public Agasobanuye movies</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      <span>My List &amp; Continue Watching</span>
                    </div>
                    <div className="flex items-center gap-2 text-zinc-500">
                      <Minus className="h-3.5 w-3.5 shrink-0" />
                      <span>VIP premieres &amp; locked seasons</span>
                    </div>
                  </div>
                </div>
                <p className="text-xs font-medium text-zinc-500">
                  {user && user.vipStatus === 'none' ? 'Current plan' : 'Included free'}
                </p>
              </div>

              {/* Monthly VIP */}
              <button
                type="button"
                onClick={() => {
                  setVipPlan('monthly');
                  if (user?.vipStatus !== 'active') scrollToCheckout();
                }}
                className={`group flex flex-col justify-between rounded-xl border p-6 text-left transition-colors cursor-pointer ${
                  vipPlan === 'monthly'
                    ? 'border-[#E50914] bg-[#141013]'
                    : 'border-white/[0.08] bg-[#0E0E12] hover:border-white/25'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-zinc-400">For regular watchers</p>
                    {vipPlan === 'monthly' && (
                      <span className="text-[11px] font-semibold text-[#E50914]">Selected</span>
                    )}
                  </div>
                  <div>
                    <h4 className="font-display text-xl font-bold text-white">VIP Monthly</h4>
                    <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                      {settings?.vipMonthlyPrice || 'Baza WhatsApp'}
                      {settings?.vipMonthlyPrice && (
                        <span className="text-xs font-normal text-zinc-400"> / 30 days</span>
                      )}
                    </p>
                  </div>
                  <div className="border-t border-white/[0.07] pt-4 space-y-2.5 text-xs text-zinc-200">
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#E50914] shrink-0" />
                      <span>All VIP movies &amp; full series seasons</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#E50914] shrink-0" />
                      <span>1080p HD &amp; 480p Data Saver</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#E50914] shrink-0" />
                      <span>Fast direct Cloudflare R2 playback</span>
                    </div>
                  </div>
                </div>
                <span
                  className={`mt-6 inline-flex h-10 w-full items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                    vipPlan === 'monthly'
                      ? 'bg-[#E50914] text-white'
                      : 'border border-white/15 bg-white/[0.04] text-white group-hover:bg-white/[0.09]'
                  }`}
                >
                  {vipPlan === 'monthly' ? 'Plan Yatoranyijwe' : 'Hitamo Monthly'}
                </span>
              </button>

              {/* Annual VIP */}
              <button
                type="button"
                onClick={() => {
                  setVipPlan('annual');
                  if (user?.vipStatus !== 'active') scrollToCheckout();
                }}
                className={`group flex flex-col justify-between rounded-xl border p-6 text-left transition-colors cursor-pointer ${
                  vipPlan === 'annual'
                    ? 'border-[#DFB76C] bg-[#14130F]'
                    : 'border-[#DFB76C]/30 bg-[#0E0E12] hover:border-[#DFB76C]/65'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#DFB76C]">Best value · Full year</p>
                    {vipPlan === 'annual' && (
                      <span className="text-[11px] font-semibold text-[#DFB76C]">Selected</span>
                    )}
                  </div>
                  <div>
                    <h4 className="font-display text-xl font-bold text-white">VIP Annual</h4>
                    <p className="mt-1 font-display text-2xl font-extrabold text-[#DFB76C] tabular-nums">
                      {settings?.vipAnnualPrice || 'Baza WhatsApp'}
                      {settings?.vipAnnualPrice && (
                        <span className="text-xs font-normal text-zinc-400"> / 365 days</span>
                      )}
                    </p>
                  </div>
                  <div className="border-t border-white/[0.07] pt-4 space-y-2.5 text-xs text-zinc-200">
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#DFB76C] shrink-0" />
                      <span>Everything in VIP Monthly for 12 months</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#DFB76C] shrink-0" />
                      <span>Early access to new Agasobanuye drops</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#DFB76C] shrink-0" />
                      <span>Priority WhatsApp VIP support</span>
                    </div>
                  </div>
                </div>
                <span
                  className={`mt-6 inline-flex h-10 w-full items-center justify-center rounded-lg text-xs font-bold transition-colors ${
                    vipPlan === 'annual'
                      ? 'bg-[#DFB76C] text-black'
                      : 'border border-[#DFB76C]/40 bg-[#DFB76C]/10 text-[#DFB76C] group-hover:bg-[#DFB76C]/20'
                  }`}
                >
                  {vipPlan === 'annual' ? 'Plan Yatoranyijwe' : 'Hitamo Annual'}
                </span>
              </button>
            </div>
          </div>

          {/* Comparison Matrix (Clean Hairline Rows) */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E0E12] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h3 className="font-display text-lg font-bold text-white">Gereranya Plans</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm min-w-[540px]">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-400">
                    <th className="py-3.5 px-6 font-medium">Feature</th>
                    <th className="py-3.5 px-4 font-medium text-center">Free</th>
                    <th className="py-3.5 px-4 font-semibold text-center text-white">VIP Monthly</th>
                    <th className="py-3.5 px-6 font-semibold text-center text-[#DFB76C]">VIP Annual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {comparisonRows.map((row) => (
                    <tr key={row.label} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-6 text-zinc-200">{row.label}</td>
                      {([row.free, row.monthly, row.annual] as const).map((val, idx) => (
                        <td
                          key={idx}
                          className={`py-3.5 text-center tabular-nums ${
                            idx === 2 ? 'px-6' : 'px-4'
                          }`}
                        >
                          {val === true ? (
                            <Check
                              className={`mx-auto h-4 w-4 ${
                                idx === 2 ? 'text-[#DFB76C]' : 'text-emerald-400'
                              }`}
                            />
                          ) : val === false ? (
                            <Minus className="mx-auto h-4 w-4 text-zinc-600" />
                          ) : (
                            <span
                              className={
                                idx === 2
                                  ? 'text-[#DFB76C] font-medium'
                                  : idx === 1
                                    ? 'text-white'
                                    : 'text-zinc-400'
                              }
                            >
                              {val}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Checkout / MTN MoMo Activation Section */}
          {user?.vipStatus !== 'active' && (
            <div
              id="vip-checkout"
              className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-6 sm:p-8"
            >
              {/* Left: MoMo Payment Steps */}
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#DFB76C] uppercase">
                    MTN MoMo Activation
                  </p>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Uko wishyura {vipPlan === 'annual' ? 'VIP Annual' : 'VIP Monthly'}
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    1. Hitamo plan hejuru · 2. Wishyure kuri MoMo · 3. Ohereza Transaction ID hano.
                  </p>
                </div>

                {(settings?.vipMomoCode || settings?.vipMomoName) ? (
                  <div className="rounded-xl border border-[#DFB76C]/30 bg-[#070709] p-5 space-y-4">
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-400">MTN MoMo Code / Phone</p>
                      <p className="font-mono text-2xl font-bold text-white tracking-wide tabular-nums select-all">
                        {settings.vipMomoCode || '—'}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {settings.vipMomoName ? `Names: ${settings.vipMomoName}` : ''}
                        {settings.vipMomoName && selectedPrice ? ' · ' : ''}
                        {selectedPrice ? (
                          <span className="text-[#DFB76C] font-semibold tabular-nums">
                            Amount: {selectedPrice}
                          </span>
                        ) : null}
                      </p>
                    </div>

                    {settings?.vipMomoCode && (
                      <div className="flex flex-wrap gap-2.5">
                        {momoHref && (
                          <a
                            href={momoHref}
                            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DFB76C] px-4 text-xs font-bold text-black transition-colors hover:bg-[#c9a156] whitespace-nowrap"
                          >
                            <PhoneCall className="h-3.5 w-3.5" />
                            <span>Wishyure MoMo Ako Kanya</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              ?.writeText(settings.vipMomoCode || '')
                              .then(() => {
                                setCopiedMomo(true);
                                window.setTimeout(() => setCopiedMomo(false), 2000);
                              });
                          }}
                          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-medium text-white hover:bg-white/[0.09] whitespace-nowrap cursor-pointer"
                        >
                          {copiedMomo ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Code</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/[0.08] bg-[#070709] p-5 text-xs text-zinc-300 leading-relaxed">
                    Kugira ngo ubone nimero ya MTN MoMo cyangwa ubwishyu bwa VIP, kanda{' '}
                    <strong>WhatsApp Support</strong> hejuru.
                  </div>
                )}

                {settings?.whatsappUrl && (
                  <a
                    href={settings.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    Ohereza Ubwishyu kuri WhatsApp Support
                  </a>
                )}
              </div>

              {/* Right: Submit Form (logged in) or Auth Card (guest) */}
              <div className="lg:col-span-6">
                {user ? (
                  <form onSubmit={(e) => void submitVipRequest(e)} className="space-y-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-400 border-b border-white/[0.07] pb-3">
                      <span>Plan selected</span>
                      <span className="font-semibold text-white">
                        {vipPlan === 'annual' ? 'VIP Annual (365 days)' : 'VIP Monthly (30 days)'}
                        {selectedPrice ? ` · ${selectedPrice}` : ''}
                      </span>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs text-zinc-400">
                        MoMo Transaction ID / Payment Reference
                      </label>
                      <input
                        type="text"
                        required
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="Ex: 1234567890 cyangwa amazina wishyuyeho"
                        className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#DFB76C] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs text-zinc-400">
                        Phone Number / Notes (optional)
                      </label>
                      <input
                        type="text"
                        value={vipNotes}
                        onChange={(e) => setVipNotes(e.target.value)}
                        placeholder="078... cyangwa icyo ushaka kongeraho"
                        className="h-11 w-full rounded-lg border border-white/10 bg-[#070709] px-3.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#DFB76C] focus:outline-none"
                      />
                    </div>

                    {vipMessage && (
                      <p
                        className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                          vipIsError
                            ? 'border-red-500/30 bg-red-500/10 text-red-300'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        }`}
                      >
                        {vipMessage}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="h-12 w-full rounded-lg bg-[#E50914] text-sm font-bold text-white transition-colors hover:bg-[#c80812] disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? 'Birimo koherezwa...' : 'Ohereza Ubusabe bwa VIP'}
                    </button>
                  </form>
                ) : showAuthModalOnVip ? (
                  renderAuthCard(true)
                ) : (
                  <div className="flex h-full flex-col justify-center rounded-xl border border-white/[0.08] bg-[#070709] p-6 space-y-4">
                    <h4 className="font-display text-xl font-bold text-white">
                      Injira mbere yo kohereza ubusabe bwa VIP
                    </h4>
                    <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                      Kora konti cyangwa winjire kugira ngo VIP yawe ihuzwe na konti yawe, ukajya
                      uyireba kuri device yose.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAuthModalOnVip(true)}
                      className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white transition-colors hover:bg-[#c80812] cursor-pointer"
                    >
                      Sign In / Create Account
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* VIP Exclusives Shelf */}
        {vipTitles.length > 0 && (
          <section id="vip-catalog" className="scroll-mt-24 space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#DFB76C] uppercase">
                  Included with VIP
                </p>
                <h2 className="font-display text-2xl font-bold text-white">
                  VIP Exclusives ({vipTitles.length})
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {vipTitles.map((item) => (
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

        {/* My List */}
        {user && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">
              My List ({savedTitles.length})
            </h2>
            {savedTitles.length === 0 ? (
              <p className="text-sm text-zinc-400">
                Save movies or series to build your personal watchlist.
              </p>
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
        )}

        {/* Watch Later */}
        {user && watchLaterTitles.length > 0 && (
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
