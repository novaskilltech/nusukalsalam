import type { Metadata } from "next";
import { Italiana, Lato, Amiri } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import FlashInfoBanner from "@/components/FlashInfoBanner";
import { BRAND_NAME, BRAND_SITE_URL, BRAND_SLOGAN } from "@/lib/config/brand";

const italiana = Italiana({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-italiana",
  display: "swap",
});

const lato = Lato({
  weight: ["300", "400", "700", "900"],
  subsets: ["latin"],
  variable: "--font-lato",
  display: "swap",
});

const amiri = Amiri({
  weight: ["400", "700"],
  subsets: ["arabic", "latin"],
  variable: "--font-amiri",
  display: "swap",
});

const SITE_TITLE = `${BRAND_NAME} — Hajj, Omra, Séjours Muslim-Friendly & Conciergerie · Lyon`;
const SITE_DESCRIPTION =
  "Agence familiale agréée à Saint-Fons (Lyon). Nous gérons votre voyage comme si c'était le nôtre : forfaits Omra dès 999 €, Hajj, séjours Dubaï/Oman/Jeddah et location de véhicules avec chauffeur en Arabie Saoudite.";

export const metadata: Metadata = {
  metadataBase: new URL(BRAND_SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${BRAND_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Nusuk Alsalam",
    "Omra Lyon",
    "Hajj Lyon",
    "Agence Omra Saint-Fons",
    "Séjours Muslim-Friendly",
    "Location véhicule Arabie Saoudite",
    "Voyage spirituel",
  ],
  authors: [{ name: BRAND_NAME }],
  alternates: {
    canonical: BRAND_SITE_URL,
  },
  openGraph: {
    title: `${BRAND_NAME} — ${BRAND_SLOGAN}`,
    description: SITE_DESCRIPTION,
    url: BRAND_SITE_URL,
    siteName: BRAND_NAME,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: `${BRAND_NAME} — Hajj, Omra & Conciergerie · Lyon`,
      },
    ],
    locale: "fr_FR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og-image.jpg"],
  },
  icons: {
    icon: [
      { url: "/logo.svg", type: "image/svg+xml" },
      { url: "/logo.png", type: "image/png" },
    ],
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={`${italiana.variable} ${lato.variable} ${amiri.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var savedTheme = localStorage.getItem('nusuk-theme-v1') || 'theme-nusuk-midnight';
                  document.documentElement.setAttribute('data-theme', savedTheme);
                } catch (e) {
                  document.documentElement.setAttribute('data-theme', 'theme-nusuk-midnight');
                }
              })();
            `,
          }}
        />
      </head>
      <body className="font-sans antialiased selection:bg-[#d7b56d]/30 selection:text-[#fdfbf7]">
        <ToastProvider>
          <FlashInfoBanner />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
