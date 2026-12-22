import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, AlertTriangle } from 'lucide-react';
import {
  BRAND_ADDRESS,
  BRAND_EMAIL,
  BRAND_LEGAL_PLACEHOLDERS,
  BRAND_NAME,
  BRAND_PHONE_PRIMARY,
  BRAND_SITE_URL,
} from '@/lib/config/brand';

export const metadata: Metadata = {
  title: 'Mentions légales & Agréments',
  description: `Mentions légales, agréments Atout France, EDV, APST et informations réglementaires de l'agence ${BRAND_NAME} à Saint-Fons (Lyon).`,
  openGraph: {
    title: `Mentions légales — ${BRAND_NAME}`,
    description: `Informations réglementaires et agréments tourisme de ${BRAND_NAME}.`,
    url: `${BRAND_SITE_URL}/legal`,
    images: [{ url: '/og-image.jpg', width: 1200, height: 630 }],
  },
};

export default function LegalPage() {
  return (
    <div className="min-h-screen text-[#fdfbf7] py-12 px-4 sm:px-6 max-w-4xl mx-auto space-y-8">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#d7b56d] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour à l’accueil
      </Link>

      <header className="space-y-2 border-b border-[#d7b56d]/25 pb-6">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#d7b56d]">
          Conformité Code du Tourisme &amp; LCEN
        </span>
        <h1 className="font-display text-4xl sm:text-5xl text-[#fdfbf7]">Mentions légales</h1>
        <p className="text-sm text-[#c8c4bc]">Dernière mise à jour : Décembre 2026</p>
      </header>

      <div className="rounded-2xl bg-amber-950/50 border border-amber-400/50 p-4 flex items-start gap-3 text-xs text-amber-100">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <p>
          <strong>Validation client requise avant mise en production :</strong> les informations signalées par{' '}
          <code>[À COMPLÉTER PAR LE CLIENT]</code> doivent être renseignées avec les références officielles de l’entreprise
          (Kbis, immatriculation Atout France <code>IM...</code> et attestation RCP).
        </p>
      </div>

      <section className="glass rounded-3xl p-6 sm:p-8 space-y-6 border border-[#d7b56d]/25 text-sm text-[#efe6d6] leading-relaxed">
        <div className="space-y-2">
          <h2 className="font-display text-2xl text-[#d7b56d]">1. Éditeur du site</h2>
          <p><strong>Enseigne commerciale :</strong> {BRAND_NAME}</p>
          <p><strong>Raison sociale &amp; Capital :</strong> {BRAND_LEGAL_PLACEHOLDERS.legalForm}</p>
          <p><strong>SIRET / RCS :</strong> {BRAND_LEGAL_PLACEHOLDERS.siretRcs}</p>
          <p><strong>Adresse du siège / agence :</strong> {BRAND_ADDRESS}</p>
          <p><strong>Directeur de la publication :</strong> {BRAND_LEGAL_PLACEHOLDERS.publicationDirector}</p>
          <p><strong>Téléphone :</strong> {BRAND_PHONE_PRIMARY}</p>
          <p><strong>E-mail :</strong> {BRAND_EMAIL}</p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" />
            2. Agréments, Immatriculation &amp; Garanties Tourisme
          </h2>
          <p>
            Conformément aux articles L.211-18 et R.211-20 du Code du tourisme, l’activité d’agence de voyages est soumise à immatriculation et garanties obligatoires :
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li><strong>Immatriculation Atout France :</strong> {BRAND_LEGAL_PLACEHOLDERS.atoutFranceIm}</li>
            <li><strong>Syndicat professionnel :</strong> Membre de Les Entreprises du Voyage (EDV)</li>
            <li><strong>Garantie financière :</strong> APST — Association Professionnelle de Solidarité du Tourisme (protection des fonds déposés)</li>
            <li><strong>Assurance Responsabilité Civile Professionnelle (RCP) :</strong> {BRAND_LEGAL_PLACEHOLDERS.rcpPolicy}</li>
            <li><strong>Accréditation aérienne :</strong> IATA</li>
          </ul>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">3. Hébergement &amp; Infrastructure</h2>
          <p>
            L’application web est hébergée sur une infrastructure cloud sécurisée (Vercel Inc. &amp; Supabase UE/Francfort),
            avec chiffrement des communications en transit (HTTPS/TLS) et cloisonnement strict des données.
          </p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">4. Propriété intellectuelle</h2>
          <p>
            L’ensemble des contenus, visuels, logos, textes et interfaces de cette plateforme est la propriété exclusive de{' '}
            {BRAND_NAME} ou de ses partenaires. Toute reproduction non autorisée est interdite.
          </p>
        </div>
      </section>
    </div>
  );
}
