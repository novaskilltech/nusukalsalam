'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Globe,
  HeartHandshake,
  Loader2,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Phone,
  Plane,
  QrCode,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { getPublicActiveGroups, submitNusukInquiryAction } from '@/lib/actions/concierge';
import { getPublicFlyers } from '@/lib/actions/flyers';
import { FlyerOffer } from '@/lib/utils/flyers';
import CubeFlyerCarousel from '@/components/CubeFlyerCarousel';
import {
  BRAND_ADDRESS,
  BRAND_EMAIL,
  BRAND_GOOGLE_RATING,
  BRAND_GOOGLE_REVIEWS_URL,
  BRAND_NAME,
  BRAND_PAYMENT_METHODS_IN_AGENCY,
  BRAND_PHONE_PRIMARY,
  BRAND_PHONE_TEL,
  BRAND_PHONES_EXTRA,
  BRAND_PROMISE,
  BRAND_SLOGAN,
  BRAND_TAGLINE,
} from '@/lib/config/brand';
import {
  CLIENT_REVIEWS,
  HAJJ_PACKAGES,
  MUSLIM_FRIENDLY_STAYS,
  OMRA_PACKAGES,
  VEHICLE_FLEET,
  type NusukInquiryCategory,
} from '@/lib/data/nusukOffers';
import { getAgencyContactWhatsAppUrl, getGroupInquiryWhatsAppUrl } from '@/lib/utils/phone';

const CATEGORY_TABS: { id: NusukInquiryCategory; label: string; defaultFormula: string }[] = [
  { id: 'OMRA', label: 'Omra', defaultFormula: 'Omra Premium (dès 1 199 €)' },
  { id: 'HAJJ', label: 'Hajj', defaultFormula: 'Hajj Sérénité (dès 4 999 €)' },
  { id: 'SEJOUR_MUSLIM_FRIENDLY', label: 'Séjours', defaultFormula: 'Dubaï — Séjour Muslim-Friendly' },
  { id: 'LOCATION_VEHICULE', label: 'Véhicules KSA', defaultFormula: 'Mercedes Classe V (Van Premium)' },
];

const FORMULA_OPTIONS_BY_CATEGORY: Record<NusukInquiryCategory, string[]> = {
  OMRA: [
    'Omra Standard (dès 999 €)',
    'Omra Premium (dès 1 199 €)',
    'Omra Vacances & Fin d’année — Vol direct (dès 1 690 €)',
    'Omra Sur-Mesure (individuel / famille)',
  ],
  HAJJ: [
    'Hajj Sérénité (dès 4 999 €)',
    'Hajj Privilège (dès 8 999 €)',
    'Accompagnement compte Nusuk Hajj',
  ],
  SEJOUR_MUSLIM_FRIENDLY: [
    'Dubaï — Séjour Muslim-Friendly',
    'Oman — Mascate & Fjords',
    'Jeddah — Mer Rouge & Al-Balad',
    'Combiné Omra + Dubaï / Oman',
  ],
  LOCATION_VEHICULE: [
    'Mercedes Classe S (Berline Prestige)',
    'Range Rover (SUV Prestige)',
    'Cadillac Escalade (SUV de Luxe)',
    'Mercedes Classe V (Van Premium 7 places)',
    'Hyundai Sonata (Berline Confort)',
    'Nissan Patrol (SUV Famille)',
  ],
};

export default function BentoLandingHub() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [flyers, setFlyers] = useState<FlyerOffer[]>([]);
  const [activeGroups, setActiveGroups] = useState<any[]>([]);
  const [reviewIdx, setReviewIdx] = useState(0);

  // Interactive Quote Form state
  const quoteSectionRef = useRef<HTMLElement | null>(null);
  const [category, setCategory] = useState<NusukInquiryCategory>('OMRA');
  const [formulaTitle, setFormulaTitle] = useState(FORMULA_OPTIONS_BY_CATEGORY.OMRA[1]);
  const [departureCity, setDepartureCity] = useState('Lyon (LYS)');
  const [desiredDates, setDesiredDates] = useState('');
  const [travelersCount, setTravelersCount] = useState(2);
  const [gender, setGender] = useState<'M' | 'F'>('M');
  const [firstName, setFirstName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [remarks, setRemarks] = useState('');
  const [consent, setConsent] = useState(true);
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{ whatsappUrl: string; savedToBackoffice: boolean } | null>(null);

  useEffect(() => {
    async function loadDynamicCatalog() {
      try {
        const [flyerList, groupsRes] = await Promise.all([
          getPublicFlyers().catch(() => []),
          getPublicActiveGroups().catch(() => ({ success: false, groups: [] })),
        ]);
        if (Array.isArray(flyerList)) setFlyers(flyerList);
        if (groupsRes && Array.isArray((groupsRes as any).groups)) {
          setActiveGroups((groupsRes as any).groups);
        }
      } catch {
        // Silent graceful degradation when Supabase is not yet connected
      }
    }
    loadDynamicCatalog();
  }, []);

  const preselectQuote = (newCategory: NusukInquiryCategory, prefilledFormula: string, defaultPlace?: string) => {
    setCategory(newCategory);
    setFormulaTitle(prefilledFormula);
    if (defaultPlace) {
      setDepartureCity(defaultPlace);
    }
    setSubmitSuccess(null);
    setSubmitError(null);
    setMobileMenuOpen(false);
    quoteSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCategorySwitch = (cat: NusukInquiryCategory) => {
    setCategory(cat);
    const tab = CATEGORY_TABS.find((t) => t.id === cat);
    if (tab) setFormulaTitle(tab.defaultFormula);
    if (cat === 'LOCATION_VEHICULE') {
      setDepartureCity('Jeddah Aéroport / La Mecque / Médine');
    } else if (departureCity.startsWith('Jeddah Aéroport')) {
      setDepartureCity('Lyon (LYS)');
    }
    setSubmitError(null);
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const res = await submitNusukInquiryAction({
        category,
        formulaTitle,
        departureCity,
        desiredDates,
        travelersCount,
        gender,
        firstName,
        familyName,
        phone,
        email,
        remarks,
        consent: consent as true,
        website,
      });

      if (res.error) {
        setSubmitError(res.error);
      } else if (res.success && res.whatsappUrl) {
        setSubmitSuccess({
          whatsappUrl: res.whatsappUrl,
          savedToBackoffice: Boolean(res.savedToBackoffice),
        });
      }
    } catch {
      setSubmitError("Erreur lors de l'envoi. Vous pouvez nous joindre directement par téléphone ou WhatsApp.");
    } finally {
      setSubmitting(false);
    }
  };

  const prestigeFleet = VEHICLE_FLEET.filter((v) => v.tier === 'PRESTIGE');
  const standardFleet = VEHICLE_FLEET.filter((v) => v.tier === 'STANDARD');
  const currentReview = CLIENT_REVIEWS[reviewIdx];

  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return 'Dates à confirmer';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-[#fdfbf7]">
      {/* 1. STICKY HEADER */}
      <header className="sticky top-0 z-40 w-full bg-[#1a1f2e]/90 backdrop-blur-md border-b border-[#d7b56d]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 py-3 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 shrink-0 group">
            <Image
              src="/logo.svg"
              alt="Logo Nusuk Alsalam"
              width={40}
              height={46}
              className="object-contain transition-transform group-hover:scale-105"
            />
            <div>
              <span className="font-display text-xl sm:text-2xl tracking-wide text-[#fdfbf7] block leading-none">
                Nusuk Alsalam
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#d7b56d] block mt-0.5">
                Hajj · Omra · Lyon
              </span>
            </div>
          </Link>

          <nav aria-label="Navigation principale" className="hidden lg:flex items-center gap-6 text-sm text-[#efe6d6]">
            <a href="#omra" className="hover:text-[#d7b56d] transition-colors">Omra</a>
            <a href="#hajj" className="hover:text-[#d7b56d] transition-colors">Hajj</a>
            <a href="#muslim-friendly" className="hover:text-[#d7b56d] transition-colors">Séjours</a>
            <a href="#car-rental" className="hover:text-[#d7b56d] transition-colors">Location KSA</a>
            <a href="#why" className="hover:text-[#d7b56d] transition-colors">Pourquoi nous</a>
            <Link href="/guides/preparation" className="hover:text-[#d7b56d] transition-colors">Guides</Link>
            <Link href="/login" className="text-[#d7b56d] font-semibold hover:text-[#f1dca4] transition-colors">
              Espace Pèlerin
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <a
              href={getAgencyContactWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#25d366]/50 bg-[#25d366]/10 hover:bg-[#25d366]/20 text-xs font-semibold text-[#fdfbf7] transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#25d366]" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => preselectQuote('OMRA', FORMULA_OPTIONS_BY_CATEGORY.OMRA[1])}
              className="btn-3d-gold px-4 py-2 rounded-full text-xs font-bold tracking-wide"
            >
              Demander un devis
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="lg:hidden p-2 rounded-lg border border-[#d7b56d]/30 text-[#d7b56d]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#1a1f2e] border-t border-[#d7b56d]/20 px-4 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <a href="#omra" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-lg bg-[#252b3d] text-[#efe6d6]">Omra</a>
              <a href="#hajj" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-lg bg-[#252b3d] text-[#efe6d6]">Hajj</a>
              <a href="#muslim-friendly" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-lg bg-[#252b3d] text-[#efe6d6]">Séjours</a>
              <a href="#car-rental" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-lg bg-[#252b3d] text-[#efe6d6]">Location KSA</a>
              <Link href="/guides/preparation" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-lg bg-[#252b3d] text-[#efe6d6]">Guides Omra</Link>
              <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-lg bg-[#252b3d] text-[#d7b56d] font-bold">Espace Pèlerin</Link>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => preselectQuote('OMRA', FORMULA_OPTIONS_BY_CATEGORY.OMRA[1])}
                className="flex-1 btn-3d-gold py-2.5 rounded-full text-xs font-bold"
              >
                Demander un devis
              </button>
              <a
                href={BRAND_PHONE_TEL}
                className="px-4 py-2.5 rounded-full border border-[#d7b56d]/40 text-xs font-semibold text-[#fdfbf7] inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5 text-[#d7b56d]" />
                Appeler
              </a>
            </div>
          </div>
        )}
      </header>

      {/* 2. HERO SECTION */}
      <section className="relative overflow-hidden border-b border-[#d7b56d]/20">
        <div className="absolute inset-0 z-0">
          <Image
            src="/images/hero-kaaba.png"
            alt="Masjid al-Haram et la Kaaba à La Mecque au crépuscule"
            fill
            priority
            className="object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0a0f1c] via-[#1a1f2e]/90 to-[#1a1f2e]/65" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#d7b56d]/15 border border-[#d7b56d]/40 text-[#f1dca4] text-xs font-bold uppercase tracking-[0.18em]">
              <Sparkles className="w-3.5 h-3.5 text-[#d7b56d]" />
              {BRAND_TAGLINE}
            </span>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl leading-[1.08] text-[#fdfbf7]">
              {BRAND_SLOGAN}
            </h1>

            <p className="text-base sm:text-lg text-[#efe6d6]/90 max-w-2xl leading-relaxed">
              Confort, suivi personnalisé et tranquillité d’esprit — de Saint-Fons aux Lieux Saints.
              Vous partez sereinement ; notre équipe familiale coordonne chaque étape : vols, visas,
              hôtels proches du Haram, transferts et Espace Pèlerin digital.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => preselectQuote('OMRA', FORMULA_OPTIONS_BY_CATEGORY.OMRA[1])}
                className="btn-3d-gold px-7 py-3.5 rounded-full text-sm font-bold inline-flex items-center gap-2"
              >
                <span>Demander un devis personnalisé</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href={BRAND_PHONE_TEL}
                className="px-6 py-3.5 rounded-full border border-[#d7b56d]/45 bg-[#1a1f2e]/70 hover:bg-[#252b3d] text-sm font-semibold text-[#fdfbf7] inline-flex items-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4 text-[#d7b56d]" />
                <span>Parler à un conseiller · {BRAND_PHONE_PRIMARY}</span>
              </a>
            </div>

            <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#c8c4bc]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#d7b56d]" /> Agence agréée Atout France · EDV · APST
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="w-4 h-4 text-[#d7b56d] fill-[#d7b56d]" /> {BRAND_GOOGLE_RATING} satisfaction client
              </span>
              <Link href="/login" className="inline-flex items-center gap-1 text-[#d7b56d] hover:underline font-semibold">
                <QrCode className="w-3.5 h-3.5" /> Accéder à mon Espace Pèlerin →
              </Link>
            </div>
          </div>

          {/* Right Highlight Card: Brand Promise & Digital Pilgrim App */}
          <div className="lg:col-span-5 space-y-4">
            <div className="glass rounded-3xl p-6 sm:p-7 border border-[#d7b56d]/35 space-y-5">
              <div className="flex items-center justify-between border-b border-[#d7b56d]/20 pb-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#d7b56d] font-bold">
                    Promesse Nusuk Alsalam
                  </p>
                  <p className="font-display text-2xl text-[#fdfbf7] mt-1">
                    Zéro stress, 100 % spiritualité
                  </p>
                </div>
                <Image src="/logo.svg" alt="Monogramme NS" width={42} height={48} />
              </div>

              <blockquote className="text-base italic text-[#f1dca4] leading-relaxed border-l-2 border-[#d7b56d] pl-4">
                {BRAND_PROMISE}
              </blockquote>

              <div className="rounded-2xl bg-[#0a0f1c]/70 border border-[#d7b56d]/20 p-4 text-center space-y-2">
                <p className="font-arabic text-xl sm:text-2xl text-[#f1dca4] leading-loose" dir="rtl" lang="ar">
                  وَلِلَّهِ عَلَى النَّاسِ حِجُّ الْبَيْتِ مَنِ اسْتَطَاعَ إِلَيْهِ سَبِيلًا
                </p>
                <p className="text-xs text-[#c8c4bc]">
                  « Et c’est un devoir envers Allah pour les gens qui ont les moyens, d’aller faire le pèlerinage de la Maison. » — Sourate Âl ‘Imrân (3:97)
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <Link
                  href="/demo-pelerin"
                  className="p-3 rounded-xl bg-[#252b3d]/80 hover:bg-[#252b3d] border border-[#d7b56d]/25 flex items-center justify-between transition-colors"
                >
                  <span className="font-semibold text-[#fdfbf7]">Démo Espace Pèlerin</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#d7b56d]" />
                </Link>
                <Link
                  href="/guides/preparation"
                  className="p-3 rounded-xl bg-[#252b3d]/80 hover:bg-[#252b3d] border border-[#d7b56d]/25 flex items-center justify-between transition-colors"
                >
                  <span className="font-semibold text-[#fdfbf7]">Guides du Pèlerin</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#d7b56d]" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. NOS FORFAITS OMRA & HAJJ (#forfaits, #omra, #hajj) */}
      <section id="forfaits" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto w-full space-y-14">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#d7b56d]">
            Nos Forfaits · Départs de Lyon &amp; Paris
          </span>
          <h2 className="font-display text-3xl sm:text-5xl text-[#fdfbf7]">
            Hajj &amp; Omra — Nos Formules
          </h2>
          <p className="text-sm sm:text-base text-[#c8c4bc]">
            Des séjours pensés pour chaque pèlerin, en individuel, couple ou famille, avec accompagnement humain et suivi digital complet.
          </p>
        </div>

        {/* OMRA */}
        <div id="omra" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#d7b56d]/20 pb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#d7b56d]">Omra toute l’année</span>
              <h3 className="font-display text-2xl sm:text-3xl text-[#fdfbf7]">Formules Omra</h3>
            </div>
            <p className="text-xs text-[#c8c4bc]">Hôtels 3★ à 5★ · Vols Lyon ou Paris – Jeddah/Médine · Visa inclus</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {OMRA_PACKAGES.map((pkg) => (
              <div
                key={pkg.id}
                className="glass rounded-3xl p-6 flex flex-col justify-between border border-[#d7b56d]/30 hover-3d"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full bg-[#d7b56d]/15 border border-[#d7b56d]/40 text-[#d7b56d] text-[10px] font-bold uppercase tracking-widest">
                      {pkg.badge}
                    </span>
                    <Plane className="w-4 h-4 text-[#d7b56d]" />
                  </div>

                  <div>
                    <h4 className="font-display text-2xl text-[#fdfbf7]">{pkg.title}</h4>
                    <p className="text-xs text-[#c8c4bc] mt-1">{pkg.subtitle}</p>
                  </div>

                  <div className="py-3 border-y border-[#d7b56d]/15">
                    <span className="text-xs text-[#c8c4bc] block">À partir de</span>
                    <span className="text-3xl font-bold text-[#d7b56d]">
                      {new Intl.NumberFormat('fr-FR').format(pkg.priceFromEur)} €
                    </span>
                    <span className="text-xs text-[#c8c4bc]"> / personne</span>
                  </div>

                  <ul className="space-y-2 text-sm text-[#efe6d6]">
                    {pkg.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#d7b56d] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  {pkg.departures && (
                    <div className="rounded-xl bg-[#0a0f1c]/70 border border-[#d7b56d]/20 p-3 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#d7b56d]">
                        Départs Vacances &amp; Directs
                      </p>
                      {pkg.departures.map((dep) => (
                        <p key={dep} className="text-xs text-[#c8c4bc] flex items-center gap-1.5">
                          <Calendar className="w-3 h-3 text-[#d7b56d] shrink-0" />
                          <span>{dep}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => preselectQuote('OMRA', `${pkg.title} (dès ${pkg.priceFromEur} €)`)}
                  className="mt-6 w-full btn-3d-gold py-3 rounded-full text-xs font-bold flex items-center justify-center gap-2"
                >
                  <span>Demander un devis {pkg.title}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* HAJJ */}
        <div id="hajj" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#d7b56d]/20 pb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#d7b56d]">Pèlerinage encadré</span>
              <h3 className="font-display text-2xl sm:text-3xl text-[#fdfbf7]">Formules Hajj</h3>
            </div>
            <p className="text-xs text-[#c8c4bc]">Accompagnement complet &amp; assistance Nusuk Hajj au départ de Lyon / Paris</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {HAJJ_PACKAGES.map((pkg) => (
              <div
                key={pkg.id}
                className="glass rounded-3xl p-6 sm:p-7 flex flex-col justify-between border border-[#d7b56d]/35 hover-3d"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-full bg-[#d7b56d]/15 border border-[#d7b56d]/40 text-[#d7b56d] text-[10px] font-bold uppercase tracking-widest">
                      {pkg.badge}
                    </span>
                    <Award className="w-5 h-5 text-[#d7b56d]" />
                  </div>

                  <div>
                    <h4 className="font-display text-3xl text-[#fdfbf7]">{pkg.title}</h4>
                    <p className="text-sm text-[#c8c4bc] mt-1">{pkg.subtitle}</p>
                  </div>

                  <div className="py-3 border-y border-[#d7b56d]/15">
                    <span className="text-xs text-[#c8c4bc] block">À partir de</span>
                    <span className="text-3xl font-bold text-[#d7b56d]">
                      {new Intl.NumberFormat('fr-FR').format(pkg.priceFromEur)} €
                    </span>
                    <span className="text-xs text-[#c8c4bc]"> / personne</span>
                  </div>

                  <ul className="space-y-2.5 text-sm text-[#efe6d6]">
                    {pkg.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#d7b56d] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => preselectQuote('HAJJ', `${pkg.title} (dès ${pkg.priceFromEur} €)`)}
                    className="flex-1 btn-3d-gold py-3 px-5 rounded-full text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <span>Préinscription &amp; Devis {pkg.title}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* PROCHAINS DÉPARTS PUBLIÉS VIA LE BACKOFFICE (si disponibles) */}
        {activeGroups.length > 0 && (
          <div className="space-y-5 pt-4">
            <div className="flex items-center justify-between border-b border-[#d7b56d]/20 pb-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-[#d7b56d]">Calendrier agence</span>
                <h3 className="font-display text-2xl sm:text-3xl text-[#fdfbf7]">Prochains départs ouverts</h3>
              </div>
              <Link href="/depart" className="text-xs font-semibold text-[#d7b56d] hover:underline">
                Voir tous les départs →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {activeGroups.slice(0, 6).map((group) => (
                <div key={group.id} className="glass rounded-2xl p-5 border border-[#d7b56d]/25 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#d7b56d]/15 text-[#d7b56d]">
                      {group.status || 'Ouvert'}
                    </span>
                    {group.price && (
                      <span className="text-sm font-bold text-[#fdfbf7]">
                        Dès {new Intl.NumberFormat('fr-FR').format(Number(group.price))} €
                      </span>
                    )}
                  </div>
                  <h4 className="font-bold text-base text-[#fdfbf7]">{group.name}</h4>
                  <p className="text-xs text-[#c8c4bc] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#d7b56d]" />
                    <span>Départ : {formatDateDisplay(group.departure_date)}</span>
                  </p>
                  {group.hotels_label && (
                    <p className="text-xs text-[#efe6d6] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#d7b56d]" />
                      <span>{group.hotels_label}</span>
                    </p>
                  )}
                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => preselectQuote('OMRA', group.name)}
                      className="flex-1 py-2 rounded-full bg-[#d7b56d] hover:bg-[#f1dca4] text-[#1a1f2e] text-xs font-bold transition-colors"
                    >
                      Demander un devis
                    </button>
                    <a
                      href={getGroupInquiryWhatsAppUrl(group)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-full border border-[#25d366]/40 text-xs text-[#fdfbf7] hover:bg-[#25d366]/15"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FLYERS DYNAMIQUES (SI PUBLIÉS DANS BACKOFFICE) */}
        {flyers.length > 0 && (
          <div className="pt-4">
            <CubeFlyerCarousel initialFlyers={flyers} />
          </div>
        )}
      </section>

      {/* 4. SÉJOURS MUSLIM-FRIENDLY (#muslim-friendly) */}
      <section id="muslim-friendly" className="py-16 bg-[#f7f3eb] text-[#2c2825] border-y border-[#d7b56d]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#a8843a]">
              Voyages sur-mesure
            </span>
            <h2 className="font-display text-3xl sm:text-5xl text-[#1a1f2e]">
              Séjours Muslim-Friendly
            </h2>
            <p className="text-sm sm:text-base text-[#6b6560]">
              Dubaï, Oman &amp; Jeddah — des séjours pensés pour votre confort spirituel et votre sérénité : hôtels sélectionnés, restauration halal et cadre respectueux de vos valeurs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {MUSLIM_FRIENDLY_STAYS.map((stay) => (
              <div
                key={stay.id}
                className="rounded-3xl overflow-hidden bg-[#fdfbf7] border border-[#a8843a]/25 shadow-lg flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-56 w-full">
                    <Image
                      src={stay.imagePath}
                      alt={`${stay.destination} — Séjour Muslim-Friendly Nusuk Alsalam`}
                      fill
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1a1f2e]/75 via-transparent to-transparent" />
                    <div className="absolute bottom-4 left-5 right-5">
                      <span className="text-[10px] uppercase tracking-widest text-[#f1dca4] font-bold">
                        {stay.tagline}
                      </span>
                      <h3 className="font-display text-3xl text-[#fdfbf7]">{stay.destination}</h3>
                    </div>
                  </div>

                  <div className="p-6 space-y-4">
                    <p className="text-sm text-[#4a443f] leading-relaxed">{stay.description}</p>
                    <ul className="space-y-1.5 text-xs text-[#2c2825]">
                      {stay.highlights.map((hl) => (
                        <li key={hl} className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#a8843a] shrink-0" />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="px-6 pb-6">
                  <button
                    type="button"
                    onClick={() =>
                      preselectQuote(
                        'SEJOUR_MUSLIM_FRIENDLY',
                        `${stay.destination} — Séjour Muslim-Friendly`,
                        'Lyon / Paris'
                      )
                    }
                    className="w-full py-3 rounded-full bg-[#1a1f2e] hover:bg-[#252b3d] text-[#d7b56d] text-xs font-bold tracking-wide transition-colors flex items-center justify-center gap-2"
                  >
                    <span>Demander un devis {stay.destination}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. LOCATION DE VÉHICULES EN ARABIE SAOUDITE (#car-rental) */}
      <section id="car-rental" className="py-16 sm:py-20 px-4 sm:px-6 max-w-7xl mx-auto w-full space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#d7b56d]">
              Mobilité &amp; Conciergerie en Arabie Saoudite
            </span>
            <h2 className="font-display text-3xl sm:text-5xl text-[#fdfbf7]">
              Location de véhicules Prestige &amp; Famille
            </h2>
            <p className="text-sm sm:text-base text-[#c8c4bc] leading-relaxed">
              Berlines, vans et SUV adaptés aux familles et groupes pour vos transferts aéroport
              (Jeddah, Médine) et vos trajets inter-villes. Réservation sur demande avec ou sans chauffeur.
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="relative h-60 sm:h-72 rounded-3xl overflow-hidden border border-[#d7b56d]/35 shadow-2xl">
              <Image
                src="/images/fleet-prestige.png"
                alt="Flotte de véhicules prestige Nusuk Alsalam en Arabie Saoudite"
                fill
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f1c]/80 via-transparent to-transparent" />
              <p className="absolute bottom-4 left-5 text-xs font-semibold text-[#f1dca4] flex items-center gap-2">
                <Car className="w-4 h-4 text-[#d7b56d]" /> Transferts Jeddah · La Mecque · Médine · Ziyarat
              </p>
            </div>
          </div>
        </div>

        {/* Gamme Prestige */}
        <div className="space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#d7b56d]">
            Gamme Prestige
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {prestigeFleet.map((veh) => (
              <div key={veh.id} className="glass rounded-2xl p-5 border border-[#d7b56d]/30 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#d7b56d]/20 text-[#f1dca4]">
                      {veh.typeLabel}
                    </span>
                    <Car className="w-4 h-4 text-[#d7b56d]" />
                  </div>
                  <h4 className="font-display text-2xl text-[#fdfbf7]">{veh.model}</h4>
                  <p className="text-xs text-[#c8c4bc]">{veh.description}</p>
                  <p className="text-xs font-semibold text-[#efe6d6] pt-1">
                    {veh.passengers} · {veh.luggage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    preselectQuote(
                      'LOCATION_VEHICULE',
                      `${veh.model} (${veh.typeLabel})`,
                      'Jeddah Aéroport / La Mecque / Médine'
                    )
                  }
                  className="w-full py-2.5 rounded-full border border-[#d7b56d]/50 hover:bg-[#d7b56d] hover:text-[#1a1f2e] text-[#d7b56d] text-xs font-bold transition-colors"
                >
                  Demander un tarif · {veh.model}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Gamme Standard */}
        <div className="space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#c8c4bc]">
            Catégories Standard &amp; Famille
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {standardFleet.map((veh) => (
              <div key={veh.id} className="glass rounded-2xl p-5 border border-white/10 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 text-[#efe6d6]">
                      {veh.typeLabel}
                    </span>
                    <Car className="w-4 h-4 text-[#c8c4bc]" />
                  </div>
                  <h4 className="font-display text-2xl text-[#fdfbf7]">{veh.model}</h4>
                  <p className="text-xs text-[#c8c4bc]">{veh.description}</p>
                  <p className="text-xs font-semibold text-[#efe6d6] pt-1">
                    {veh.passengers} · {veh.luggage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    preselectQuote(
                      'LOCATION_VEHICULE',
                      `${veh.model} (${veh.typeLabel})`,
                      'Jeddah Aéroport / La Mecque / Médine'
                    )
                  }
                  className="w-full py-2.5 rounded-full border border-[#d7b56d]/35 hover:bg-[#d7b56d] hover:text-[#1a1f2e] text-[#fdfbf7] text-xs font-bold transition-colors"
                >
                  Demander un tarif · {veh.model}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. POURQUOI NOUS CHOISIR & ESPACE PÈLERIN DIGITAL (#why) */}
      <section id="why" className="py-16 bg-[#0a0f1c]/80 border-y border-[#d7b56d]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#d7b56d]">
                Confiance &amp; Sérénité
              </span>
              <h2 className="font-display text-3xl sm:text-4xl text-[#fdfbf7]">
                Pourquoi faire confiance à Nusuk Alsalam ?
              </h2>
              <p className="text-sm text-[#c8c4bc] leading-relaxed">
                Un accompagnement humain, de Saint-Fons aux Lieux Saints, complété par notre plateforme
                digitale pèlerin pour centraliser vos documents, rites et horaires en temps réel.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2">
                {[
                  { title: '98 % satisfaction', desc: 'Retours vérifiés de nos familles et pèlerins' },
                  { title: 'Agence agréée', desc: 'Atout France · EDV · APST · IATA · RCP' },
                  { title: 'Devis transparent', desc: 'Aucun frais caché, paiement sécurisé en agence' },
                  { title: 'Suivi 24/7 sur place', desc: 'Équipe dédiée à La Mecque & Médine' },
                ].map((item) => (
                  <div key={item.title} className="p-4 rounded-2xl bg-[#1a1f2e] border border-[#d7b56d]/20">
                    <p className="font-bold text-sm text-[#d7b56d]">{item.title}</p>
                    <p className="text-xs text-[#c8c4bc] mt-1">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Espace Pèlerin Digital Showcase */}
            <div className="lg:col-span-7 glass rounded-3xl p-6 sm:p-8 border border-[#d7b56d]/35 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#d7b56d]/20 pb-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#d7b56d]">
                    Inclus avec chaque voyage
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl text-[#fdfbf7]">
                    Votre Espace Pèlerin &amp; Backoffice intégré
                  </h3>
                </div>
                <Link
                  href="/login"
                  className="btn-3d-gold px-5 py-2.5 rounded-full text-xs font-bold shrink-0 text-center"
                >
                  Connexion Pèlerin →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-2xl bg-[#0a0f1c]/70 border border-white/10 space-y-1.5">
                  <FileText className="w-5 h-5 text-[#d7b56d]" />
                  <h4 className="font-bold text-[#fdfbf7]">Passeports, Visas &amp; Billets</h4>
                  <p className="text-xs text-[#c8c4bc]">
                    Dépôt sécurisé et accès instantané à vos billets d’avion, e-visas et vouchers hôteliers.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#0a0f1c]/70 border border-white/10 space-y-1.5">
                  <Compass className="w-5 h-5 text-[#d7b56d]" />
                  <h4 className="font-bold text-[#fdfbf7]">Programme &amp; Guide des Rites</h4>
                  <p className="text-xs text-[#c8c4bc]">
                    Étapes de l’Omra et du Hajj, invocations, visites (Ziyarat) et rappels quotidiens.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#0a0f1c]/70 border border-white/10 space-y-1.5">
                  <QrCode className="w-5 h-5 text-[#d7b56d]" />
                  <h4 className="font-bold text-[#fdfbf7]">Badge Pèlerin &amp; Rooming</h4>
                  <p className="text-xs text-[#c8c4bc]">
                    Badge d’identification imprimable et répartition claire des chambres en famille.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#0a0f1c]/70 border border-white/10 space-y-1.5">
                  <HeartHandshake className="w-5 h-5 text-[#d7b56d]" />
                  <h4 className="font-bold text-[#fdfbf7]">Assistance &amp; Transferts</h4>
                  <p className="text-xs text-[#c8c4bc]">
                    Coordination en direct avec nos chauffeurs et accompagnateurs sur place.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Agréments Strip */}
          <div id="trust" className="rounded-2xl bg-[#1a1f2e] border border-[#d7b56d]/25 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#efe6d6]">
              <span className="font-bold uppercase tracking-wider text-[#d7b56d]">Agréments &amp; Garanties :</span>
              {['Atout France', 'EDV · Les Entreprises du Voyage', 'APST · Garantie financière', 'IATA', 'RCP SwissLife / Hiscox'].map((acc) => (
                <span key={acc} className="px-3 py-1 rounded-full bg-[#252b3d] border border-[#d7b56d]/25">
                  {acc}
                </span>
              ))}
            </div>
            <Link href="/legal" className="text-xs text-[#d7b56d] hover:underline font-semibold">
              Consulter les informations légales →
            </Link>
          </div>
        </div>
      </section>

      {/* 7. AVIS CLIENTS (#avis) */}
      <section id="avis" className="py-16 px-4 sm:px-6 max-w-7xl mx-auto w-full space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#d7b56d]">
              {BRAND_GOOGLE_RATING} · Avis vérifiés
            </span>
            <h2 className="font-display text-3xl sm:text-4xl text-[#fdfbf7] mt-1">
              C’est vous qui en parlez le mieux
            </h2>
          </div>
          <a
            href={BRAND_GOOGLE_REVIEWS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[#d7b56d] hover:underline inline-flex items-center gap-1"
          >
            <span>Voir les avis sur Google Maps</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="glass rounded-3xl p-6 sm:p-8 border border-[#d7b56d]/30 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 text-[#d7b56d]">
              {Array.from({ length: currentReview.rating }).map((_, idx) => (
                <Star key={idx} className="w-4 h-4 fill-[#d7b56d]" />
              ))}
              <span className="ml-2 text-xs text-[#c8c4bc]">{currentReview.source}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Avis précédent"
                onClick={() => setReviewIdx((prev) => (prev - 1 + CLIENT_REVIEWS.length) % CLIENT_REVIEWS.length)}
                className="p-2 rounded-full border border-[#d7b56d]/30 hover:bg-[#d7b56d]/15 text-[#d7b56d]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Avis suivant"
                onClick={() => setReviewIdx((prev) => (prev + 1) % CLIENT_REVIEWS.length)}
                className="p-2 rounded-full border border-[#d7b56d]/30 hover:bg-[#d7b56d]/15 text-[#d7b56d]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <p className="text-lg sm:text-xl text-[#fdfbf7] leading-relaxed italic">
            « {currentReview.quote} »
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
            <div>
              <p className="font-bold text-sm text-[#d7b56d]">{currentReview.author}</p>
              <p className="text-xs text-[#c8c4bc]">{currentReview.context}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CLIENT_REVIEWS.map((rev, idx) => (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => setReviewIdx(idx)}
                  className={`px-3 py-1 rounded-full text-[11px] transition-colors ${
                    idx === reviewIdx
                      ? 'bg-[#d7b56d] text-[#1a1f2e] font-bold'
                      : 'bg-[#252b3d] text-[#c8c4bc] hover:text-[#fdfbf7]'
                  }`}
                >
                  {rev.author}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 8. FORMULAIRE DEVIS / PRÉ-INSCRIPTION LIVE & CONTACT (#contact) */}
      <section
        id="contact"
        ref={quoteSectionRef}
        className="py-16 sm:py-20 bg-[#0a0f1c] border-t border-[#d7b56d]/30"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left: Interactive Quote Form */}
          <div className="lg:col-span-7 glass rounded-3xl p-6 sm:p-8 border border-[#d7b56d]/40 space-y-6">
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#d7b56d]">
                Devis &amp; Pré-inscription sans engagement
              </span>
              <h2 className="font-display text-3xl sm:text-4xl text-[#fdfbf7]">
                Demander votre devis personnalisé
              </h2>
              <p className="text-xs sm:text-sm text-[#c8c4bc]">
                Aucun paiement par carte en ligne requis : votre demande est transmise directement à notre équipe à Saint-Fons et peut être poursuivie en un clic sur WhatsApp.
              </p>
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-2">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleCategorySwitch(tab.id)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${
                    category === tab.id
                      ? 'bg-[#d7b56d] text-[#1a1f2e] shadow-md'
                      : 'bg-[#1a1f2e] border border-[#d7b56d]/30 text-[#efe6d6] hover:border-[#d7b56d]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmitQuote} className="space-y-4">
              {/* Honeypot invisible */}
              <input
                type="text"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden="true"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="quote-formula" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    Formule / Service souhaité *
                  </label>
                  <select
                    id="quote-formula"
                    value={formulaTitle}
                    onChange={(e) => setFormulaTitle(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  >
                    {FORMULA_OPTIONS_BY_CATEGORY[category].map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                    {!FORMULA_OPTIONS_BY_CATEGORY[category].includes(formulaTitle) && (
                      <option value={formulaTitle}>{formulaTitle}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="quote-city" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    {category === 'LOCATION_VEHICULE' ? 'Trajet / Prise en charge' : 'Ville de départ souhaitée'}
                  </label>
                  <input
                    id="quote-city"
                    type="text"
                    value={departureCity}
                    onChange={(e) => setDepartureCity(e.target.value)}
                    placeholder="Ex: Lyon (LYS), Paris (CDG), Marseille..."
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="quote-dates" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    Période ou dates souhaitées
                  </label>
                  <input
                    id="quote-dates"
                    type="text"
                    value={desiredDates}
                    onChange={(e) => setDesiredDates(e.target.value)}
                    placeholder="Ex: Vacances de décembre, Février 2027..."
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="quote-count" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    Voyageurs *
                  </label>
                  <input
                    id="quote-count"
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={travelersCount}
                    onChange={(e) => setTravelersCount(Number(e.target.value) || 1)}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="quote-gender" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    Civilité
                  </label>
                  <select
                    id="quote-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'M' | 'F')}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  >
                    <option value="M">Monsieur</option>
                    <option value="F">Madame</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="quote-firstname" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    Prénom *
                  </label>
                  <input
                    id="quote-firstname"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Votre prénom"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="quote-lastname" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    Nom *
                  </label>
                  <input
                    id="quote-lastname"
                    type="text"
                    required
                    value={familyName}
                    onChange={(e) => setFamilyName(e.target.value)}
                    placeholder="Votre nom"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="quote-phone" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    Téléphone / WhatsApp *
                  </label>
                  <input
                    id="quote-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="06 00 00 00 00"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="quote-email" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                    E-mail (facultatif)
                  </label>
                  <input
                    id="quote-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@exemple.fr"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="quote-remarks" className="block text-xs font-semibold text-[#efe6d6] mb-1.5">
                  Précisions (chambre familiale, proximité Haram, enfants, besoins particuliers…)
                </label>
                <textarea
                  id="quote-remarks"
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Précisez vos souhaits pour que nous préparions un devis précis..."
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm border border-[#d7b56d]/40 focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#c8c4bc] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#d7b56d]"
                />
                <span>
                  J’accepte que mes informations soient traitées par {BRAND_NAME} uniquement pour établir mon devis et me recontacter (voir{' '}
                  <Link href="/privacy" className="text-[#d7b56d] underline">politique de confidentialité</Link>).
                </span>
              </label>

              {submitError && (
                <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-400/50 text-xs text-red-200">
                  {submitError}
                </div>
              )}

              {submitSuccess && (
                <div className="p-4 rounded-2xl bg-emerald-950/60 border border-[#d7b56d]/60 space-y-3">
                  <p className="text-sm font-bold text-[#f1dca4] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#d7b56d]" />
                    Demande de devis préparée {submitSuccess.savedToBackoffice ? 'et enregistrée dans notre Backoffice' : ''} !
                  </p>
                  <p className="text-xs text-[#efe6d6]">
                    Cliquez ci-dessous pour envoyer immédiatement le récapitulatif de votre demande sur WhatsApp à un conseiller Nusuk Alsalam :
                  </p>
                  <a
                    href={submitSuccess.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#25d366] hover:bg-[#20bd5a] text-[#0a0f1c] text-xs font-bold transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Envoyer mon devis sur WhatsApp ({BRAND_PHONE_PRIMARY})</span>
                  </a>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-3d-gold px-7 py-3.5 rounded-full text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  <span>{submitting ? 'Envoi en cours...' : 'Valider ma demande de devis'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right: Agency Coordinates & In-Agency Payment Methods */}
          <div className="lg:col-span-5 space-y-6">
            <div className="glass rounded-3xl p-6 sm:p-7 border border-[#d7b56d]/30 space-y-5">
              <h3 className="font-display text-2xl text-[#fdfbf7]">
                Votre agence familiale à Saint-Fons (Lyon)
              </h3>

              <div className="space-y-3 text-sm text-[#efe6d6]">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#d7b56d] shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-[#fdfbf7]">Adresse de l’agence</p>
                    <p className="text-xs text-[#c8c4bc]">{BRAND_ADDRESS}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#d7b56d] shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-[#fdfbf7]">Ligne directe &amp; Conseillers</p>
                    <a href={BRAND_PHONE_TEL} className="text-sm font-bold text-[#d7b56d] hover:underline block">
                      {BRAND_PHONE_PRIMARY}
                    </a>
                    <p className="text-xs text-[#c8c4bc] mt-1">
                      Autres lignes : {BRAND_PHONES_EXTRA.join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#d7b56d] shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-[#fdfbf7]">E-mail</p>
                    <a href={`mailto:${BRAND_EMAIL}`} className="text-xs text-[#d7b56d] hover:underline">
                      {BRAND_EMAIL}
                    </a>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/10">
                <a
                  href={getAgencyContactWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 rounded-full bg-[#25d366]/15 hover:bg-[#25d366]/25 border border-[#25d366]/50 text-[#fdfbf7] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageSquare className="w-4 h-4 text-[#25d366]" />
                  <span>Écrire directement sur WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="glass rounded-3xl p-6 border border-[#d7b56d]/25 space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#d7b56d]">
                Moyens de règlement acceptés après devis
              </p>
              <p className="text-xs text-[#c8c4bc]">
                Aucun encaissement par carte sur ce site. Une fois votre devis validé, réglez en agence ou par virement :
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {BRAND_PAYMENT_METHODS_IN_AGENCY.map((pm) => (
                  <span key={pm} className="px-3 py-1 rounded-full bg-[#1a1f2e] border border-[#d7b56d]/25 text-[11px] text-[#efe6d6]">
                    {pm}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. FOOTER (zéro lien cassé) */}
      <footer className="bg-[#060911] border-t border-[#d7b56d]/20 py-10 px-4 sm:px-6 text-xs text-[#c8c4bc]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Image src="/logo.svg" alt="Nusuk Alsalam" width={30} height={35} />
              <span className="font-display text-xl text-[#fdfbf7]">{BRAND_NAME}</span>
            </div>
            <p>{BRAND_ADDRESS}</p>
            <p className="text-[#d7b56d]">{BRAND_PHONE_PRIMARY} · {BRAND_EMAIL}</p>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#fdfbf7] uppercase tracking-wider text-[11px]">Voyages &amp; Services</p>
            <ul className="space-y-1.5">
              <li><a href="#omra" className="hover:text-[#d7b56d]">Forfaits Omra</a></li>
              <li><a href="#hajj" className="hover:text-[#d7b56d]">Forfaits Hajj</a></li>
              <li><a href="#muslim-friendly" className="hover:text-[#d7b56d]">Séjours Muslim-Friendly</a></li>
              <li><a href="#car-rental" className="hover:text-[#d7b56d]">Location véhicules KSA</a></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#fdfbf7] uppercase tracking-wider text-[11px]">Plateforme Pèlerin</p>
            <ul className="space-y-1.5">
              <li><Link href="/login" className="hover:text-[#d7b56d]">Connexion Pèlerin</Link></li>
              <li><Link href="/demo-pelerin" className="hover:text-[#d7b56d]">Démo Espace Pèlerin</Link></li>
              <li><Link href="/guides/preparation" className="hover:text-[#d7b56d]">Guides &amp; Préparation</Link></li>
              <li><Link href="/backoffice/login" className="hover:text-[#d7b56d]">Accès Backoffice Agence</Link></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#fdfbf7] uppercase tracking-wider text-[11px]">Informations &amp; Conformité</p>
            <ul className="space-y-1.5">
              <li><Link href="/qui-sommes-nous" className="hover:text-[#d7b56d]">À propos de {BRAND_NAME}</Link></li>
              <li><Link href="/cgv" className="hover:text-[#d7b56d]">Conditions Générales de Vente (CGV)</Link></li>
              <li><Link href="/legal" className="hover:text-[#d7b56d]">Mentions légales &amp; Agréments</Link></li>
              <li><Link href="/privacy" className="hover:text-[#d7b56d]">Politique de confidentialité (RGPD)</Link></li>
            </ul>
          </div>
        </div>

        <div className="max-w-7xl mx-auto mt-8 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#c8c4bc]/80">
          <p>© {new Date().getFullYear()} {BRAND_NAME} SAS (981 091 432 R.C.S. Lyon). Tous droits réservés. Agence agréée Atout France IM069240005, EDV &amp; garantie APST.</p>
          <p className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[#d7b56d]" /> France · Arabie Saoudite · Émirats · Oman
          </p>
        </div>
      </footer>
    </div>
  );
}
