/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '15mb',
    },
  },
  async redirects() {
    return [
      { source: '/en', destination: '/', permanent: true },
      { source: '/en/:path*', destination: '/', permanent: true },
      { source: '/ar', destination: '/', permanent: true },
      { source: '/ar/:path*', destination: '/', permanent: true },
      { source: '/la-methode', destination: '/#forfaits', permanent: true },
      { source: '/promotions/omra-fin-annee-2026', destination: '/#forfaits', permanent: true },
      { source: '/mentions-legales', destination: '/legal', permanent: true },
      { source: '/politique-de-confidentialite', destination: '/privacy', permanent: true },
      { source: '/a-propos', destination: '/qui-sommes-nous', permanent: true },
    ];
  },
  async headers() {
    const noStoreHeader = [
      {
        key: 'Cache-Control',
        value: 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      },
    ];
    return [
      { source: '/backoffice/:path*', headers: noStoreHeader },
      { source: '/dashboard/:path*', headers: noStoreHeader },
      { source: '/api/:path*', headers: noStoreHeader },
    ];
  },
};

module.exports = nextConfig;
