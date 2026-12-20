import type { SiteSettings } from '../types/cinema';

export type MobileMoneyProvider = 'MTN' | 'AIRTEL';

export function normalizeRwandaMsisdn(raw: string): string | null {
  const digits = (raw || '').replace(/[^\d]/g, '');
  if (/^07[2389]\d{7}$/.test(digits)) {
    return `250${digits.slice(1)}`;
  }
  if (/^2507[2389]\d{7}$/.test(digits)) {
    return digits;
  }
  return null;
}

export function buildMomoUssdCode(momoCode?: string, priceText?: string): string | null {
  const cleaned = (momoCode || '').replace(/\s+/g, '').replace(/^\+/, '');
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

  return /^[0-9*#]+$/.test(ussd) ? ussd : null;
}

export function buildAirtelUssdCode(airtelNumber?: string, priceText?: string): string | null {
  const cleaned = (airtelNumber || '').replace(/\s+/g, '').replace(/^\+/, '');
  if (!cleaned || !/^[0-9*#]+$/.test(cleaned)) return null;
  const amountDigits = (priceText || '').replace(/[^\d]/g, '');

  let ussd = '';
  if (/^07\d{8}$/.test(cleaned)) {
    ussd = `*500*1*${cleaned}${amountDigits ? `*${amountDigits}` : ''}#`;
  } else if (/^2507\d{8}$/.test(cleaned)) {
    ussd = `*500*1*0${cleaned.slice(3)}${amountDigits ? `*${amountDigits}` : ''}#`;
  } else if (cleaned.startsWith('*')) {
    const base = cleaned.endsWith('#') ? cleaned.slice(0, -1) : cleaned;
    ussd = `${base}#`;
  } else {
    return null;
  }

  return /^[0-9*#]+$/.test(ussd) ? ussd : null;
}

export function buildMomoTelHref(momoCode?: string, priceText?: string): string | null {
  const ussd = buildMomoUssdCode(momoCode, priceText);
  return ussd ? `tel:${ussd.replace(/#/g, '%23')}` : null;
}

export function buildProviderTelHref(
  provider: MobileMoneyProvider,
  numberOrCode?: string,
  priceText?: string
): string | null {
  const ussd =
    provider === 'AIRTEL'
      ? buildAirtelUssdCode(numberOrCode, priceText)
      : buildMomoUssdCode(numberOrCode, priceText);
  return ussd ? `tel:${ussd.replace(/#/g, '%23')}` : null;
}

export function resolveSupportMomoNumber(settings?: SiteSettings | null): string {
  if (!settings) return '';
  const dedicated = (settings.supportMomoNumber || '').trim();
  if (dedicated) return dedicated;
  const vip = (settings.vipMomoCode || '').trim();
  if (vip) return vip;
  return (settings.contactPhone || '').trim();
}

export function resolveSupportAirtelNumber(settings?: SiteSettings | null): string {
  if (!settings) return '';
  return (settings.supportAirtelNumber || '').trim();
}

export function resolveSupportMomoName(settings?: SiteSettings | null): string {
  if (!settings) return '';
  return (settings.supportMomoName || settings.vipMomoName || '').trim();
}

export function formatMomoDisplay(raw: string): string {
  const trimmed = (raw || '').trim();
  const digits = trimmed.replace(/[\s\-+]/g, '');
  if (/^2507\d{8}$/.test(digits)) {
    const local = `0${digits.slice(3)}`;
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  }
  if (/^07\d{8}$/.test(digits)) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return trimmed;
}

export function isMerchantMomoCode(raw: string): boolean {
  const cleaned = (raw || '').replace(/\s+/g, '');
  return cleaned.startsWith('*182*8*1*') || /^\d{4,8}$/.test(cleaned);
}
