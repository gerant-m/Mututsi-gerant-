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
            <span>Subira kuri Website</span>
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
                  The Home of Kinyarwanda Agasobanuye Cinema
                </h1>
              </header>
              <p>
                <strong className="text-white">{siteName}</strong> ni urubuga rw&apos;imyidagaduro
                ruhuza abakunzi ba filime n&apos;ama-series yasobanuwe mu Kinyarwanda (Agasobanuye)
                n&apos;abasobanuzi bakunzwe mu Rwanda nka Rocky Kimomo, Junior Giti, Sankara,
                Savimbi, PK, Gaheza n&apos;abandi.
              </p>
              <p>
                Intego yacu ni ugutanga uburyo bwihuse, bufite ishusho nziza (HD &amp; Data Saver),
                bworohereza buri wese kureba cyangwa guhitamo abasobanuzi akunda kuri telefone,
                mudasobwa cyangwa Smart TV.
              </p>
              <div className="rounded-xl border border-white/[0.08] bg-[#090E16] p-4 space-y-1.5 text-xs sm:text-sm">
                <p className="font-semibold text-white">Twandikire / Contact Support</p>
                <p className="text-slate-400">Email: {contactEmail}</p>
                <p className="text-slate-400">Telefone / WhatsApp: {contactPhone}</p>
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
                  Politiki y&apos;Ibanga no Kurinda Amakuru
                </h1>
              </header>
              <p>
                Kuri <strong className="text-white">{siteName}</strong>, dufata ibanga ry&apos;amakuru
                yawe nk&apos;ikintu cy&apos;ingenzi. Iyi politiki isobanura amakuru dukusanya n&apos;uko
                akoreshwa.
              </p>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  1. Amakuru ya Konti yawe
                </h2>
                <p>
                  Iyo wiyandikishije kuri MY KEGA, tubika izina ryawe, email yawe, n&apos;urutonde
                  rwa filime wahisemo (My List &amp; Continue Watching) kugira ngo ubashe gukomereza
                  aho wagarukiye ku gikoresho cyose.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  2. Cookies &amp; Google AdSense
                </h2>
                <p>
                  Urubuga rwacu rukoresha cookies z&apos;ibanze kugira ngo rukomeze kumenya ko
                  winjiye muri konti yawe. Nanone dukoresha <strong className="text-white">Google AdSense</strong>{' '}
                  n&apos;abafatanyabikorwa bayo bashobora gukoresha cookies (harimo DoubleClick / Google
                  Advertising cookies) mu kwerekana matangazo ajyanye n&apos;ibyo ukunda.
                </p>
                <p>
                  Ushobora guhagarika matangazo yihariye igihe cyose unyuze kuri{' '}
                  <a
                    href="https://adssettings.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#22C3E6] underline"
                  >
                    Google Ads Settings
                  </a>{' '}
                  cyangwa{' '}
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
                  3. Kubaza cyangwa Gusiba Amakuru
                </h2>
                <p>
                  Ukeneye ibisobanuro cyangwa gusaba gusiba konti yawe, twandikire kuri{' '}
                  <span className="text-white">{contactEmail}</span> cyangwa kuri{' '}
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
                  Amategeko n&apos;Amabwiriza yo Gukoresha {siteName}
                </h1>
              </header>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">1. Imikoreshereze</h2>
                <p>
                  {siteName} igenewe kureba imyidagaduro ku giti cyawe gusa. Ntibyemewe gukoresha
                  urubuga mu buryo buhungabanya umutekano warwo cyangwa abandi bakoresha.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  2. Konti &amp; VIP Membership
                </h2>
                <p>
                  Ubusabe bwa VIP bwemezwa nyuma yo kugenzura kode y&apos;ubwishyu (MTN MoMo). Konti
                  ya VIP igenewe nyirayo gusa kandi imara igihe cy&apos;ukwezi cyangwa umwaka
                  ukurikije ifatabuguzi wahisemo.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  3. Ibitekerezo &amp; Amatora
                </h2>
                <p>
                  Abakoresha bagomba kwandika ibitekerezo byubaha abandi mu mwanya w&apos;ibiganiro.
                  Ubuyobozi bufite uburenganzira bwo gusiba ibitekerezo biteye nabi cyangwa bihonyora
                  amategeko.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  4. Uburenganzira &amp; Twandikire
                </h2>
                <p>
                  Ku bijyanye n&apos;uburenganzira bw&apos;ibihangano cyangwa ubufasha ubwo ari
                  bwose, mwatwandikira kuri <span className="text-white">{contactEmail}</span> cyangwa{' '}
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
