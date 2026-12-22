import type { Metadata } from 'next';
import BentoLandingHub from '@/components/BentoLandingHub';
import {
  BRAND_ADDRESS,
  BRAND_EMAIL,
  BRAND_NAME,
  BRAND_PHONE_PRIMARY,
  BRAND_SITE_URL,
  BRAND_SLOGAN,
} from '@/lib/config/brand';

export const metadata: Metadata = {
  title: `${BRAND_NAME} — Hajj, Omra, Séjours Muslim-Friendly & Conciergerie · Lyon`,
  description:
    "Agence familiale agréée à Saint-Fons (Lyon). Forfaits Omra dès 999 €, Hajj dès 4 999 €, séjours Dubaï / Oman / Jeddah et location de véhicules avec chauffeur en Arabie Saoudite.",
  keywords: [
    "Nusuk Alsalam",
    "Omra Lyon",
    "Omra Paris",
    "Hajj 2027",
    "Agence voyage musulmane Lyon",
    "Séjours Muslim-Friendly",
    "Location voiture La Mecque Médine",
  ],
  openGraph: {
    title: `${BRAND_NAME} — ${BRAND_SLOGAN}`,
    description:
      "Agence familiale agréée (Atout France, EDV, APST) à Saint-Fons (Lyon). Omra dès 999 €, Hajj, séjours Muslim-Friendly et flotte véhicules prestige.",
    url: BRAND_SITE_URL,
    siteName: BRAND_NAME,
    locale: "fr_FR",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: `${BRAND_NAME} — Hajj, Omra & Conciergerie · Lyon`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_NAME} — Hajj, Omra & Conciergerie · Lyon`,
    description:
      "Omra dès 999 €, Hajj dès 4 999 €, séjours Dubaï / Oman / Jeddah & véhicules VIP. Demandez votre devis personnalisé.",
    images: ["/og-image.jpg"],
  },
};

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TravelAgency",
    name: BRAND_NAME,
    description:
      "Agence de voyage familiale agréée à Saint-Fons (Lyon) spécialisée dans le Hajj, l'Omra, les séjours Muslim-Friendly et la conciergerie en Arabie Saoudite.",
    url: BRAND_SITE_URL,
    logo: `${BRAND_SITE_URL}/logo.png`,
    image: `${BRAND_SITE_URL}/og-image.jpg`,
    telephone: BRAND_PHONE_PRIMARY,
    email: BRAND_EMAIL,
    address: {
      "@type": "PostalAddress",
      streetAddress: "45 Avenue Jean Jaurès",
      addressLocality: "Saint-Fons",
      postalCode: "69190",
      addressRegion: "Auvergne-Rhône-Alpes",
      addressCountry: "FR",
    },
    areaServed: ["FR", "BE", "CH", "SA", "AE", "OM"],
    serviceType: [
      "Pèlerinage Omra",
      "Pèlerinage Hajj",
      "Séjours Muslim-Friendly",
      "Location de véhicules en Arabie Saoudite",
      "Espace Pèlerin Digital",
    ],
  };

  return (
    <main className="min-h-screen text-main font-sans relative overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <BentoLandingHub />
    </main>
  );
}
