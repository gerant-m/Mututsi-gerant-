import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Coffee,
  Copy,
  Loader2,
  Lock,
  PhoneCall,
  Smartphone,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { SiteSettings } from '../types/cinema';
import {
  buildAirtelUssdCode,
  buildMomoUssdCode,
  buildProviderTelHref,
  formatMomoDisplay,
  normalizeRwandaMsisdn,
  resolveSupportAirtelNumber,
  resolveSupportMomoName,
  resolveSupportMomoNumber,
  type MobileMoneyProvider,
} from '../utils/momo';

interface BuyMeCoffeeViewProps {
  settings: SiteSettings;
  onBack: () => void;
}

interface PaymentConfigResponse {
  pawapayConfigured: boolean;
  environment?: 'sandbox' | 'production';
}

interface DepositResponse {
  depositId: string;
  status: string;
  error?: string;
}

interface StatusResponse {
  depositId: string;
  status: string;
  failureReason?: string | null;
}

const PRESET_AMOUNTS = [1000, 2000, 5000, 10000];

export const BuyMeCoffeeView: React.FC<BuyMeCoffeeViewProps> = ({ settings, onBack }) => {
  const [selectedAmount, setSelectedAmount] = useState<number>(1000);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [provider, setProvider] = useState<MobileMoneyProvider>('MTN');
  const [phoneNumber, setPhoneNumber] = useState<string>('');

  const [pawapayConfigured, setPawapayConfigured] = useState<boolean>(false);
  const [configLoaded, setConfigLoaded] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [depositId, setDepositId] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'pending' | 'completed' | 'failed' | 'ussd'>('idle');
  const [failureReason, setFailureReason] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'number' | 'ussd' | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<PaymentConfigResponse>('/api/payments/config')
      .then((res) => {
        if (!active) return;
        setPawapayConfigured(Boolean(res?.pawapayConfigured));
      })
      .catch(() => {
        if (!active) return;
        setPawapayConfigured(false);
      })
      .finally(() => {
        if (active) setConfigLoaded(true);
      });
    return () => {
      active = false;
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  const effectiveAmount = useMemo(() => {
    const trimmed = customAmount.trim();
    if (!trimmed) return selectedAmount;
    const parsed = Math.floor(Number(trimmed));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [customAmount, selectedAmount]);

  const recipientMtn = resolveSupportMomoNumber(settings);
  const recipientAirtel = resolveSupportAirtelNumber(settings);
  const recipientName = resolveSupportMomoName(settings);

  const activeRecipient =
    provider === 'AIRTEL' && recipientAirtel ? recipientAirtel : recipientMtn;
  const activeUssdProvider: MobileMoneyProvider =
    provider === 'AIRTEL' && recipientAirtel ? 'AIRTEL' : 'MTN';

  const ussdCode = useMemo(() => {
    if (!activeRecipient) return null;
    const amtStr = effectiveAmount > 0 ? String(effectiveAmount) : '';
    return activeUssdProvider === 'AIRTEL'
      ? buildAirtelUssdCode(activeRecipient, amtStr)
      : buildMomoUssdCode(activeRecipient, amtStr);
  }, [activeRecipient, activeUssdProvider, effectiveAmount]);

  const telHref = useMemo(() => {
    if (!activeRecipient) return null;
    const amtStr = effectiveAmount > 0 ? String(effectiveAmount) : '';
    return buildProviderTelHref(activeUssdProvider, activeRecipient, amtStr);
  }, [activeRecipient, activeUssdProvider, effectiveAmount]);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const startPolling = (id: string) => {
    stopPolling();
    let attempts = 0;
    pollTimerRef.current = window.setInterval(async () => {
      attempts += 1;
      try {
        const res = await apiRequest<StatusResponse>(
          `/api/payments/pawapay/status/${encodeURIComponent(id)}`
        );
        const upper = (res?.status || '').toUpperCase();
        if (upper === 'COMPLETED') {
          stopPolling();
          setPaymentStatus('completed');
        } else if (upper === 'FAILED' || upper === 'REJECTED') {
          stopPolling();
          setFailureReason(res?.failureReason || 'Kwishyura ntibyakunze. Ongera ugerageze.');
          setPaymentStatus('failed');
        } else if (attempts >= 30) {
          stopPolling();
          setFailureReason('Ntiturabona igisubizo cya Mobile Money. Reba SMS kuri telefone yawe.');
          setPaymentStatus('failed');
        }
      } catch {
        // Keep polling gently on transient network hiccups
      }
    }, 4000);
  };

  const handleCopy = (val: string, key: 'number' | 'ussd') => {
    if (!val.trim()) return;
    navigator.clipboard?.writeText(val.trim()).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFailureReason(null);

    if (effectiveAmount < 100 || effectiveAmount > 500000) {
      setErrorMsg('Andika amafaranga ari hagati ya 100 RWF na 500,000 RWF.');
      return;
    }

    if (!pawapayConfigured) {
      if (!activeRecipient) {
        setErrorMsg('Nimero ya Mobile Money ntirashyirwamo muri Admin Studio.');
        return;
      }
      setPaymentStatus('ussd');
      return;
    }

    const msisdn = normalizeRwandaMsisdn(phoneNumber);
    if (!msisdn) {
      setErrorMsg('Andika nimero ya telefone yo mu Rwanda yemewe (urugero: 078xxxxxxx).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<DepositResponse>('/api/payments/pawapay/deposit', {
        method: 'POST',
        body: JSON.stringify({
          provider,
          amount: effectiveAmount,
          phoneNumber: msisdn,
        }),
      });
      if (!res?.depositId) {
        throw new Error(res?.error || 'Could not start Mobile Money payment.');
      }
      setDepositId(res.depositId);
      setPaymentStatus('pending');
      startPolling(res.depositId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Habaye ikibazo mu gutangira kwishyura.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    stopPolling();
    setPaymentStatus('idle');
    setDepositId(null);
    setFailureReason(null);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-gradient-to-b from-[#FF8C42] via-[#FF7C38] to-[#F36726] px-4 py-8 sm:py-14 flex flex-col items-center justify-center relative">
      <div className="w-full max-w-[440px] mb-4">
        <button
          type="button"
          onClick={() => {
            stopPolling();
            onBack();
          }}
          className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/30 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Subira kuri {settings.siteName || 'KEGAFILMS'}</span>
        </button>
      </div>

      <div className="w-full max-w-[440px] rounded-[28px] bg-white p-6 sm:p-9 shadow-[0_24px_60px_rgba(124,45,18,0.28)] text-slate-900">
        {/* Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF2E8] border border-[#FCD9BD] text-[#C25E1A] mb-3 shadow-xs">
            <Coffee className="h-8 w-8" strokeWidth={1.9} aria-hidden="true" />
          </div>
          <h1 className="font-display text-[26px] font-extrabold tracking-tight text-[#111827] leading-tight">
            Buy Me a Coffee
          </h1>
          <p className="mt-1.5 text-[13px] text-slate-500">
            Support {settings.siteName || 'KEGAFILMS'} with a quick mobile money payment
          </p>
        </div>

        {/* IDLE FORM */}
        {paymentStatus === 'idle' && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {/* Preset amounts (3 + 1 centered, matching design) */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2.5">
                {PRESET_AMOUNTS.slice(0, 3).map((amt) => {
                  const active = !customAmount.trim() && selectedAmount === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setCustomAmount('');
                        setSelectedAmount(amt);
                        setErrorMsg(null);
                      }}
                      className={`h-11 rounded-xl border text-[13px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'border-[#F2823A] bg-[#FFF8F3] text-[#D9661E] shadow-[0_0_0_1px_rgba(242,130,58,0.25)]'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {amt.toLocaleString()} RWF
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-center">
                {(() => {
                  const amt = PRESET_AMOUNTS[3];
                  const active = !customAmount.trim() && selectedAmount === amt;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomAmount('');
                        setSelectedAmount(amt);
                        setErrorMsg(null);
                      }}
                      className={`h-11 px-5 rounded-xl border text-[13px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'border-[#F2823A] bg-[#FFF8F3] text-[#D9661E] shadow-[0_0_0_1px_rgba(242,130,58,0.25)]'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {amt.toLocaleString()} RWF
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Custom amount */}
            <input
              type="number"
              inputMode="numeric"
              min={100}
              max={500000}
              step={100}
              value={customAmount}
              onChange={(e) => {
                setCustomAmount(e.target.value.replace(/[^\d]/g, ''));
                setErrorMsg(null);
              }}
              placeholder="Or enter custom amount"
              className="h-12 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-center text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#F2823A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F2823A]/20"
            />

            {/* Select Provider */}
            <div className="space-y-2">
              <label className="block text-[13px] font-bold text-slate-800">
                Select Provider
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['MTN', 'AIRTEL'] as const).map((prov) => {
                  const active = provider === prov;
                  return (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => {
                        setProvider(prov);
                        setErrorMsg(null);
                      }}
                      className={`h-11 rounded-xl border flex items-center justify-center gap-2 text-[13px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'border-[#F2823A] bg-[#FFF8F3] text-[#111827] shadow-[0_0_0_1px_rgba(242,130,58,0.2)]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Smartphone
                        className={`h-4 w-4 ${active ? 'text-[#D9661E]' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span>{prov === 'MTN' ? 'MTN' : 'Airtel'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* When PawaPay API is live: show sender Phone Number input.
                When no API is configured: show owner SIM number + live USSD code for instant 1-tap dial! */}
            {pawapayConfigured ? (
              <div className="space-y-2">
                <label htmlFor="coffee-phone" className="block text-[13px] font-bold text-slate-800">
                  Phone Number
                </label>
                <input
                  id="coffee-phone"
                  type="tel"
                  inputMode="tel"
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder={provider === 'AIRTEL' ? '073xxxxxxx' : '078xxxxxxx'}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#F2823A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F2823A]/20"
                />
              </div>
            ) : activeRecipient ? (
              <div className="space-y-2.5">
                <div className="rounded-xl border border-[#FCD9BD] bg-[#FFF8F3] px-4 py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#B85A1D]">
                      {activeUssdProvider === 'AIRTEL' ? 'Airtel Money SIM' : 'MTN MoMo SIM'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(activeRecipient, 'number')}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C25E1A] hover:underline cursor-pointer"
                    >
                      {copiedKey === 'number' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span className="text-emerald-600">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="font-mono text-lg font-black tracking-wide text-slate-900">
                    {formatMomoDisplay(activeRecipient)}
                  </p>
                  {recipientName && (
                    <p className="text-xs text-slate-600">
                      Name: <span className="font-semibold text-slate-900">{recipientName}</span>
                    </p>
                  )}
                  {provider === 'AIRTEL' && !recipientAirtel && (
                    <p className="text-[11px] text-amber-700 pt-0.5">
                      Nimero ya Airtel ntirashyirwamo — koresha MTN MoMo iri hejuru.
                    </p>
                  )}
                </div>

                {ussdCode && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Code (USSD)
                      </p>
                      <p className="font-mono text-xs font-bold text-slate-900 truncate">
                        {ussdCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(ussdCode, 'ussd')}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedKey === 'ussd' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          <span className="text-emerald-600">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!pawapayConfigured && telHref && effectiveAmount >= 100 ? (
              <a
                href={telHref}
                className="h-12 w-full rounded-xl bg-gradient-to-r from-[#FF9952] to-[#F27C38] px-4 text-[15px] font-bold text-white shadow-[0_10px_24px_rgba(242,124,56,0.35)] transition-all hover:brightness-105 flex items-center justify-center gap-2"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>
                  Pay {effectiveAmount.toLocaleString()} RWF · {activeUssdProvider === 'AIRTEL' ? 'Airtel' : 'MTN MoMo'}
                </span>
              </a>
            ) : (
              <button
                type="submit"
                disabled={submitting || effectiveAmount < 100}
                className="h-12 w-full rounded-xl bg-gradient-to-r from-[#FF9952] to-[#F27C38] px-4 text-[15px] font-bold text-white shadow-[0_10px_24px_rgba(242,124,56,0.35)] transition-all hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sending prompt...</span>
                  </>
                ) : (
                  <>
                    <Coffee className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Pay {effectiveAmount > 0 ? effectiveAmount.toLocaleString() : '0'} RWF
                    </span>
                  </>
                )}
              </button>
            )}

            <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400 pt-1">
              <Lock className="h-3 w-3 text-amber-500" aria-hidden="true" />
              <span>
                {!configLoaded
                  ? 'Direct MTN MoMo / Airtel Money'
                  : pawapayConfigured
                    ? 'Secured by PawaPay'
                    : 'Direct MTN MoMo / Airtel Money'}
              </span>
            </p>
          </form>
        )}

        {/* DIRECT SIM USSD FALLBACK (when PAWAPAY_API_TOKEN is not yet configured) */}
        {paymentStatus === 'ussd' && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-center space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                {activeUssdProvider === 'AIRTEL' ? 'Airtel Money' : 'MTN MoMo'} ·{' '}
                {effectiveAmount.toLocaleString()} RWF
              </p>
              <p className="font-mono text-2xl font-black text-slate-900 tracking-wide">
                {formatMomoDisplay(activeRecipient)}
              </p>
              {recipientName && (
                <p className="text-xs font-medium text-slate-600">
                  Name: <span className="font-bold text-slate-900">{recipientName}</span>
                </p>
              )}
              {provider === 'AIRTEL' && !recipientAirtel && (
                <p className="text-[11px] text-amber-700 pt-1">
                  Airtel number is not set yet — sending to MTN MoMo number above.
                </p>
              )}
            </div>

            {ussdCode && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    USSD Code
                  </p>
                  <p className="font-mono text-sm font-bold text-slate-900 truncate mt-0.5">
                    {ussdCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(ussdCode, 'ussd')}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {copiedKey === 'ussd' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-600">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="space-y-2">
              {telHref && (
                <a
                  href={telHref}
                  className="h-12 w-full rounded-xl bg-gradient-to-r from-[#FF9952] to-[#F27C38] px-4 text-sm font-bold text-white shadow-[0_10px_24px_rgba(242,124,56,0.35)] transition-all hover:brightness-105 flex items-center justify-center gap-2"
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  <span>Ohereza {effectiveAmount.toLocaleString()} RWF (Dial)</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => handleCopy(activeRecipient, 'number')}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'number' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span className="text-emerald-600">Nimero yakopowe!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Nimero</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={resetForm}
                className="h-9 w-full text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ← Hindura amafaranga cyangwa provider
              </button>
            </div>
          </div>
        )}

        {/* PAWAPAY PENDING */}
        {paymentStatus === 'pending' && (
          <div className="mt-7 text-center space-y-4 py-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-[#F27C38]">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Reba kuri telefone yawe
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Twohereje ubutumwa bwo kwishyura{' '}
                <span className="font-bold text-slate-800">
                  {effectiveAmount.toLocaleString()} RWF
                </span>{' '}
                kuri <span className="font-mono font-semibold text-slate-800">{phoneNumber}</span>.
                Shyiramo PIN yawe ya {provider} wemeze.
              </p>
            </div>
            {depositId && (
              <p className="font-mono text-[10px] text-slate-400 break-all">Ref: {depositId}</p>
            )}
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Hagarika / Subira inyuma
            </button>
          </div>
        )}

        {/* PAWAPAY COMPLETED */}
        {paymentStatus === 'completed' && (
          <div className="mt-7 text-center space-y-4 py-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-extrabold text-slate-900">
                Murakoze cyane!
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Inkunga yawe ya{' '}
                <span className="font-bold text-slate-900">
                  {effectiveAmount.toLocaleString()} RWF
                </span>{' '}
                yakiriwe neza kuri {settings.siteName || 'KEGAFILMS'}.
              </p>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="h-11 w-full rounded-xl bg-gradient-to-r from-[#FF9952] to-[#F27C38] px-4 text-sm font-bold text-white cursor-pointer hover:brightness-105"
            >
              Subira kureba filime
            </button>
          </div>
        )}

        {/* PAWAPAY FAILED */}
        {paymentStatus === 'failed' && (
          <div className="mt-7 text-center space-y-4 py-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertCircle className="h-7 w-7" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Kwishyura ntibyakunze
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {failureReason || 'Ongera ugerageze nyuma y’akanya.'}
              </p>
            </div>
            <button
              type="button"
              onClick={resetForm}
              className="h-11 w-full rounded-xl bg-gradient-to-r from-[#FF9952] to-[#F27C38] px-4 text-sm font-bold text-white cursor-pointer hover:brightness-105"
            >
              Ongera ugerageze
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
