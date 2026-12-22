export const BRAND_NAME = 'Nusuk Alsalam';
export const BRAND_SHORT_NAME = 'Nusuk Alsalam';
export const BRAND_TAGLINE = 'Agence familiale · Hajj & Omra · Lyon';
export const BRAND_SLOGAN = 'Nous gérons votre voyage comme si c’était le nôtre.';
export const BRAND_PROMISE = "« On s'occupe de tout, sauf de vos valises et de votre passeport. »";

const rawSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    'https://nusukalsalam.com';

export const BRAND_SITE_URL = rawSiteUrl.replace(/\/+$/, '');

export const BRAND_ADDRESS = '45 Avenue Jean Jaurès, 69190 Saint-Fons, France';
export const BRAND_CITY = 'Saint-Fons (Lyon)';
export const BRAND_EMAIL = 'contact@nusukalsalam.com';

export const BRAND_PHONE_PRIMARY = '+33 7 58 26 80 44';
export const BRAND_PHONE_TEL = 'tel:+33758268044';
export const BRAND_WHATSAPP_RAW = '33758268044';

export const BRAND_PHONES_EXTRA = [
    '+33 7 77 10 77 71',
    '+966 55 998 5088',
    '+33 9 53 51 28 43',
] as const;

export const BRAND_GOOGLE_REVIEWS_URL = 'https://maps.app.goo.gl/tcpoAkRDFRDvzggV8';
export const BRAND_GOOGLE_RATING = '5,0 / 5';

export const BRAND_ACCREDITATIONS = [
    { name: 'Atout France', detail: 'Immatriculation opérateur de voyages (en cours de publication légale)' },
    { name: 'EDV', detail: 'Membre Les Entreprises du Voyage' },
    { name: 'APST', detail: 'Garantie financière des fonds déposés' },
    { name: 'IATA', detail: 'Accréditation billetterie aérienne internationale' },
    { name: 'Assurance RCP', detail: 'Responsabilité Civile Professionnelle (SwissLife / Hiscox)' },
] as const;

export const BRAND_PAYMENT_METHODS_IN_AGENCY = [
    'Visa',
    'Mastercard',
    'Cartes Bancaires (CB)',
    'Apple Pay',
    'Google Pay',
    'Chèques-Vacances ANCV',
    'Virement bancaire',
] as const;

export const BRAND_LEGAL_PLACEHOLDERS = {
    legalForm: '[À COMPLÉTER PAR LE CLIENT — Forme juridique & Capital social]',
    siretRcs: '[À COMPLÉTER PAR LE CLIENT — SIRET / RCS Lyon]',
    atoutFranceIm: '[À COMPLÉTER PAR LE CLIENT — N° Atout France IM069XXXXXX]',
    rcpPolicy: '[À COMPLÉTER PAR LE CLIENT — N° de police RCP SwissLife / Hiscox]',
    publicationDirector: '[À COMPLÉTER PAR LE CLIENT — Nom du directeur de publication]',
} as const;
