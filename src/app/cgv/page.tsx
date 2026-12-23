import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import {
  BRAND_ADDRESS,
  BRAND_EMAIL,
  BRAND_LEGAL_PLACEHOLDERS,
  BRAND_NAME,
  BRAND_PAYMENT_METHODS_IN_AGENCY,
  BRAND_PHONE_PRIMARY,
  BRAND_SITE_URL,
} from '@/lib/config/brand';

export const metadata: Metadata = {
  title: 'Conditions Générales de Vente (CGV)',
  description: `Conditions Générales de Vente des forfaits Omra, Hajj, séjours sur-mesure et location de véhicules proposés par ${BRAND_NAME}.`,
  openGraph: {
    title: `CGV — ${BRAND_NAME}`,
    description: `Conditions générales de vente et modalités de devis/réservation ${BRAND_NAME}.`,
    url: `${BRAND_SITE_URL}/cgv`,
    images: [{ url: '/og-image.jpg', width: 1200, height: 630 }],
  },
};

export default function CgvPage() {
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
          Droit de la consommation &amp; Code du Tourisme
        </span>
        <h1 className="font-display text-4xl sm:text-5xl text-[#fdfbf7]">
          Conditions Générales de Vente
        </h1>
        <p className="text-sm text-[#c8c4bc]">Applicable aux devis, pré-inscriptions et contrats de voyage {BRAND_NAME}</p>
      </header>

      <div className="rounded-2xl bg-amber-950/50 border border-amber-400/50 p-4 flex items-start gap-3 text-xs text-amber-100">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <p>
          <strong>Derniers éléments à valider avant mise en production :</strong> le barème d’annulation contractuel, la
          référence de police d’assurance RCP et la confirmation d’adhésion au médiateur MTV.
        </p>
      </div>

      <section className="glass rounded-3xl p-6 sm:p-8 space-y-6 border border-[#d7b56d]/25 text-sm text-[#efe6d6] leading-relaxed">
        <div className="space-y-2">
          <h2 className="font-display text-2xl text-[#d7b56d]">Article 1 — Objet &amp; Champ d’application</h2>
          <p>
            Les présentes Conditions Générales de Vente régissent les prestations de voyages à forfait (Omra, Hajj, séjours
            Muslim-Friendly) et services de mobilité proposés par <strong>{BRAND_LEGAL_PLACEHOLDERS.legalForm}</strong>,
            immatriculée {BRAND_LEGAL_PLACEHOLDERS.siretRcs}, immatriculation Atout France <strong>IM069240005</strong>,
            garantie financière {BRAND_LEGAL_PLACEHOLDERS.apstGuarantee} ({BRAND_ADDRESS}, {BRAND_EMAIL},{' '}
            {BRAND_PHONE_PRIMARY}).
          </p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">Article 2 — Devis, Pré-inscription &amp; Formation du Contrat</h2>
          <p>
            Le site internet {BRAND_SITE_URL} fonctionne sur le principe de la <strong>demande de devis et pré-inscription sans paiement en ligne</strong>.
            L’envoi d’une demande n’emporte pas facturation immédiate : un contrat écrit conforme au Code du tourisme (incluant le programme détaillé, le prix TTC et l’information précontractuelle) est remis au client pour signature avant tout versement d’acompte.
          </p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">Article 3 — Tarifs &amp; Modalités de règlement</h2>
          <p>
            Les tarifs affichés (« À partir de ») sont exprimés en euros TTC par personne, sous réserve de disponibilité aérienne et hôtelière au moment de l’émission du devis définitif.
            Après validation du contrat, les règlements sont acceptés en agence ou par virement :{' '}
            <strong>{BRAND_PAYMENT_METHODS_IN_AGENCY.join(', ')}</strong>.
          </p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">Article 4 — Formalités Passeports, Visas &amp; Hajj Nusuk</h2>
          <p>
            Chaque pèlerin doit disposer d’un passeport valide au moins 6 mois après la date de retour et satisfaire aux exigences sanitaires et administratives du Royaume d’Arabie Saoudite. Pour le Hajj, l’inscription reste soumise aux quotas et règles officielles du Ministère du Hajj via la plateforme Nusuk.
          </p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">Article 5 — Absence de droit de rétractation &amp; Annulation</h2>
          <p>
            Conformément à l’article L.221-28 12° du Code de la consommation, les prestations de services d’hébergement, de transport et de loisirs fournies à une date déterminée ne bénéficient pas du droit de rétractation légal de 14 jours.
          </p>
          <p className="text-xs text-[#c8c4bc]">
            Barème d’annulation contractuel : [À COMPLÉTER PAR LE CLIENT selon les conditions aériennes/hôtelières applicables].
          </p>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <h2 className="font-display text-2xl text-[#d7b56d]">Article 6 — Réclamations &amp; Médiation du Tourisme</h2>
          <p>
            Toute réclamation doit être adressée par e-mail à {BRAND_EMAIL} ou par courrier à {BRAND_ADDRESS}.
            À défaut de réponse satisfaisante dans un délai de 60 jours, le client peut saisir le Médiateur du Tourisme et du Voyage (MTV) — [À COMPLÉTER PAR LE CLIENT : confirmation adhésion MTV].
          </p>
        </div>
      </section>
    </div>
  );
}
