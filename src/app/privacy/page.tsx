import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Lock } from 'lucide-react';
import {
  BRAND_ADDRESS,
  BRAND_EMAIL,
  BRAND_NAME,
  BRAND_SITE_URL,
} from '@/lib/config/brand';

export const metadata: Metadata = {
  title: 'Politique de confidentialité (RGPD)',
  description: `Politique de protection des données personnelles et exercice des droits RGPD (export & suppression DSAR) sur ${BRAND_NAME}.`,
  openGraph: {
    title: `Confidentialité & RGPD — ${BRAND_NAME}`,
    description: `Engagement de ${BRAND_NAME} pour la protection de vos données personnelles et documents de voyage.`,
    url: `${BRAND_SITE_URL}/privacy`,
    images: [{ url: '/og-image.jpg', width: 1200, height: 630 }],
  },
};

export default function PrivacyPage() {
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
          Protection des données · RGPD
        </span>
        <h1 className="font-display text-4xl sm:text-5xl text-[#fdfbf7]">
          Politique de confidentialité
        </h1>
        <p className="text-sm text-[#c8c4bc]">Responsable de traitement : NUSUK ALSALAM SAS (981 091 432 R.C.S. Lyon) — {BRAND_ADDRESS}</p>
      </header>

      <section className="glass rounded-3xl p-6 sm:p-8 space-y-6 border border-[#d7b56d]/25 text-sm text-[#efe6d6] leading-relaxed">
        <div className="space-y-2">
          <h2 className="font-display text-2xl text-[#d7b56d] flex items-center gap-2">
            <Lock className="w-5 h-5" />
            1. Données collectées &amp; Finalités
          </h2>
          <p>
            Dans le cadre de vos demandes de devis et de l’accès à votre Espace Pèlerin, {BRAND_NAME} collecte uniquement les données strictement nécessaires :
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li><strong>Devis &amp; Pré-inscription :</strong> identité, téléphone/WhatsApp, e-mail facultatif, ville de départ et préférences de voyage (base légale : mesures précontractuelles).</li>
            <li><strong>Dossier Pèlerin (après confirmation) :</strong> copies de passeports, visas, informations de vol et d’hébergement (base légale : exécution du contrat de voyage et obligation réglementaire d’émission de visas).</li>
            <li><strong>Contexte religieux (Art. 9 RGPD) :</strong> l’organisation d’un pèlerinage Hajj/Omra pouvant révéler des convictions religieuses, vos données font l’objet de mesures renforcées de chiffrement, cloisonnement et accès restreint.</li>
          </ul>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">2. Durées de conservation</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li><strong>Demandes de devis sans suite :</strong> 12 mois maximum.</li>
            <li><strong>Copies de passeports &amp; pièces d’identité :</strong> purge automatique après la fin du séjour (selon les règles de rétention configurées).</li>
            <li><strong>Dossiers contractuels &amp; facturation :</strong> 5 ans après le retour (obligations comptables et légales).</li>
          </ul>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">3. Sous-traitants &amp; Transferts</h2>
          <p>
            Vos données ne sont jamais revendues. Elles sont transmises uniquement aux prestataires nécessaires à l’exécution du voyage (compagnies aériennes, hôteliers, autorités saoudiennes pour les visas) et hébergées auprès de prestataires techniques encadrés (Supabase Union Européenne — eu-west-1 Irlande, Vercel).
          </p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">4. Exercice de vos droits (DSAR)</h2>
          <p>
            Vous disposez d’un droit d’accès, de rectification, de portabilité et d’effacement de vos données.
            Les pèlerins inscrits peuvent exporter ou demander la suppression de leurs données directement depuis leur{' '}
            <Link href="/dashboard/privacy" className="text-[#d7b56d] underline">Espace Pèlerin (/dashboard/privacy)</Link>,
            ou par e-mail à <a href={`mailto:${BRAND_EMAIL}`} className="text-[#d7b56d] underline">{BRAND_EMAIL}</a>.
          </p>
        </div>
      </section>
    </div>
  );
}
