import type { Metadata } from 'next';
import { BRAND_NAME } from '@/lib/config/brand';

export const metadata: Metadata = {
  title: `Nos Formules & Accompagnement — ${BRAND_NAME}`,
  description: `Découvrez les formules Omra, Hajj, séjours Muslim-Friendly et conciergerie familiale ${BRAND_NAME} à Saint-Fons (Lyon).`,
};

export default function LaMethodeLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
