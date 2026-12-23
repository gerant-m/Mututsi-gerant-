import React from 'react';
import { ArrowLeft, FileText, Info, ShieldCheck } from 'lucide-react';
import type { SiteSettings } from '../types/cinema';

export type PolicySection = 'about' | 'privacy' | 'terms';

interface PolicyInfoViewProps {
  section: PolicySection;
  settings: SiteSettings;
  onSelectSection: (section: PolicySection) => void;
  onBack: () => void;
}

export const PolicyInfoView: React.FC<PolicyInfoViewProps> = ({
  section,
  settings,
  onSelectSection,
  onBack,
}) => {
  const siteName = settings?.siteName || 'KEGAFILMS.NET';
  const contactEmail = settings?.contactEmail || 'info@kegafilms.net';
  const contactPhone = settings?.contactPhone || '+250 794 186 614';

  return (
    <div className="min-h-screen bg-[#0D131D] pt-24 pb-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#141C2A] px-4 text-xs sm:text-sm font-medium text-slate-200 hover:bg-[#1A2436] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Website</span>
          </button>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'about' as PolicySection, label: 'About Us', icon: Info },
              { id: 'privacy' as PolicySection, label: 'Privacy Policy', icon: ShieldCheck },
              { id: 'terms' as PolicySection, label: 'Terms & Conditions', icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectSection(tab.id)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#22C3E6] text-[#090E16]'
                      : 'border border-white/10 bg-[#141C2A] text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <article className="rounded-2xl border border-white/[0.08] bg-[#141C2A] p-6 sm:p-10 space-y-6 text-sm text-slate-300 leading-relaxed">
          {section === 'about' && (
            <>
              <header className="space-y-2 border-b border-white/[0.08] pb-5">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#F5C518] uppercase">
                  About {siteName}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  Streaming Movies, Series &amp; Curated Interpreters
                </h1>
              </header>
              <p>
                <strong className="text-white">{siteName}</strong> is an entertainment streaming
                platform connecting movie and series fans with top voice interpreters, fast
                playback, and organized episode libraries.
              </p>
              <p>
                Our goal is to deliver a smooth experience with HD &amp; Data Saver quality options
                across phones, laptops, and Smart TVs.
              </p>
              <div className="rounded-xl border border-white/[0.08] bg-[#090E16] p-4 space-y-1.5 text-xs sm:text-sm">
                <p className="font-semibold text-white">Contact Support</p>
                <p className="text-slate-400">Email: {contactEmail}</p>
                <p className="text-slate-400">Phone / WhatsApp: {contactPhone}</p>
              </div>
            </>
          )}

          {section === 'privacy' && (
            <>
              <header className="space-y-2 border-b border-white/[0.08] pb-5">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#F5C518] uppercase">
                  Privacy Policy
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  Privacy Policy &amp; Data Protection
                </h1>
              </header>
              <p>
                At <strong className="text-white">{siteName}</strong>, we take your privacy
                seriously. This policy explains what information we collect and how we use it.
              </p>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  1. Your Account Information
                </h2>
                <p>
                  When you sign up, we store your name, email address, watchlist, and continue
                  watching progress so you can resume seamlessly across devices.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  2. Cookies &amp; Google AdSense
                </h2>
                <p>
                  We use essential cookies to keep you signed in. We also work with{' '}
                  <strong className="text-white">Google AdSense</strong> and its partners, which may
                  use cookies (including DoubleClick / Google Advertising cookies) to display
                  relevant ads.
                </p>
                <p>
                  You can opt out of personalized advertising anytime via{' '}
                  <a
                    href="https://adssettings.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#22C3E6] underline"
                  >
                    Google Ads Settings
                  </a>{' '}
                  or{' '}
                  <a
                    href="https://www.aboutads.info/choices/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#22C3E6] underline"
                  >
                    aboutads.info
                  </a>
                  .
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  3. Questions &amp; Data Deletion
                </h2>
                <p>
                  To ask questions or request account deletion, contact us at{' '}
                  <span className="text-white">{contactEmail}</span> or{' '}
                  <span className="text-white">{contactPhone}</span>.
                </p>
              </section>
            </>
          )}

          {section === 'terms' && (
            <>
              <header className="space-y-2 border-b border-white/[0.08] pb-5">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#F5C518] uppercase">
                  Terms &amp; Conditions
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  Terms of Use for {siteName}
                </h1>
              </header>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">1. Acceptable Use</h2>
                <p>
                  {siteName} is intended for personal entertainment only. Do not misuse the platform
                  or compromise the security of the service or other viewers.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  2. Accounts &amp; VIP Membership
                </h2>
                <p>
                  VIP requests are activated after verifying your payment reference. VIP access is
                  for the account holder only and remains active for the duration of the chosen plan.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  3. Comments &amp; Voting
                </h2>
                <p>
                  Viewers must keep comments respectful. Administrators reserve the right to remove
                  abusive or unlawful content.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  4. Rights &amp; Contact
                </h2>
                <p>
                  For copyright inquiries or general support, email us at{' '}
                  <span className="text-white">{contactEmail}</span> or reach{' '}
                  <span className="text-white">{contactPhone}</span>.
                </p>
              </section>
            </>
          )}
        </article>
      </div>
    </div>
  );
};
