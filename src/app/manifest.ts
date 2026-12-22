import { MetadataRoute } from 'next';
import { BRAND_NAME } from '@/lib/config/brand';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND_NAME} — Hajj, Omra & Espace Pèlerin`,
    short_name: BRAND_NAME,
    description:
      "Agence familiale agréée à Saint-Fons (Lyon). Centralisez vos documents de voyage, suivez votre programme et accédez à votre assistance 24/7.",
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0f1c',
    theme_color: '#1a1f2e',
    icons: [
      {
        src: '/logo.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
