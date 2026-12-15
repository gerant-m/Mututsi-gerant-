import React, { useEffect, useRef } from 'react';
import type { SiteSettings } from '../types/cinema';

interface AdBannerProps {
  settings: SiteSettings;
  slotId?: string;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export const AdBanner: React.FC<AdBannerProps> = ({ settings, slotId }) => {
  const pushedRef = useRef(false);
  const clientId = (settings?.adsenseClientId || '').trim();
  const activeSlot = (slotId || settings?.bannerSlotId || '').trim();

  useEffect(() => {
    if (!settings?.adsEnabled || !clientId || !activeSlot || pushedRef.current) return;
    pushedRef.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // ignore adblock or preview environment
    }
  }, [settings?.adsEnabled, clientId, activeSlot]);

  if (!settings?.adsEnabled || !clientId || !activeSlot) {
    return null;
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 py-3">
      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#101014] p-2 text-center">
        <ins
          className="adsbygoogle block"
          data-ad-client={clientId}
          data-ad-slot={activeSlot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </div>
  );
};
