import { z } from 'zod';
import { BRAND_NAME, BRAND_WHATSAPP_RAW } from '@/lib/config/brand';

export type NusukInquiryCategory =
    | 'OMRA'
    | 'HAJJ'
    | 'SEJOUR_MUSLIM_FRIENDLY'
    | 'LOCATION_VEHICULE';

export interface OmraPackage {
    id: string;
    title: string;
    subtitle: string;
    priceFromEur: number;
    badge: string;
    highlights: string[];
    departures?: string[];
}

export interface HajjPackage {
    id: string;
    title: string;
    subtitle: string;
    priceFromEur: number;
    badge: string;
    highlights: string[];
}

export interface MuslimFriendlyStay {
    id: string;
    destination: string;
    tagline: string;
    description: string;
    imagePath: string;
    highlights: string[];
}

export interface VehicleOption {
    id: string;
    model: string;
    tier: 'PRESTIGE' | 'STANDARD';
    typeLabel: string;
    passengers: string;
    luggage: string;
    description: string;
}

export interface ClientReview {
    id: string;
    author: string;
    context: string;
    source: string;
    rating: number;
    quote: string;
}

export const OMRA_PACKAGES: OmraPackage[] = [
    {
        id: 'omra-standard',
        title: 'Omra Standard',
        subtitle: 'Disponible toute l’année · Individuel, couple ou famille',
        priceFromEur: 999,
        badge: 'ESSENTIEL',
        highlights: [
            'Vols Lyon ou Paris — Jeddah',
            'Hôtels 3★ à 4★ sélectionnés',
            'Visa Omra & démarches incluses',
            'Accompagnement de Saint-Fons aux Lieux Saints',
        ],
    },
    {
        id: 'omra-premium',
        title: 'Omra Premium',
        subtitle: 'Proximité Haram & confort supérieur',
        priceFromEur: 1199,
        badge: 'RECOMMANDÉ',
        highlights: [
            'Hôtels 4★ à 5★ proches du Haram',
            'Vols réguliers Lyon / Paris',
            'Transferts privés ou confort en Arabie Saoudite',
            'Suivi spirituel & Espace Pèlerin dédié',
        ],
    },
    {
        id: 'omra-vacances-direct',
        title: 'Omra Vacances & Fin d’année',
        subtitle: '10 nuits · 2 villes · Vols directs Lyon ou Paris',
        priceFromEur: 1690,
        badge: 'VOL DIRECT',
        highlights: [
            '6 nuits à La Mecque + 4 nuits à Médine',
            'Vol direct Lyon ou Paris vers Jeddah / Médine',
            'Encadrement familial et visites (Ziyarat)',
            'Espace Pèlerin digital inclus (documents & rites)',
        ],
        departures: [
            'Vacances Toussaint — Départ Lyon ou Paris (10 nuits)',
            'Vacances Hiver — Départ Lyon ou Paris (10 nuits)',
            'Printemps & Vacances scolaires — Dates sur demande',
            'Sur-mesure toute l’année (individuel ou famille)',
        ],
    },
];

export const HAJJ_PACKAGES: HajjPackage[] = [
    {
        id: 'hajj-serenite',
        title: 'Hajj Sérénité',
        subtitle: 'Pèlerinage encadré au départ de Lyon & Paris',
        priceFromEur: 4999,
        badge: 'ACCOMPAGNÉ',
        highlights: [
            'Assistance complète pour votre compte Nusuk Hajj',
            'Hôtels 3★ à 4★ proches du Haram',
            'Programme spirituel guidé avant et pendant le séjour',
            'Équipe présente sur place à La Mecque, Mina & Médine',
        ],
    },
    {
        id: 'hajj-privilege',
        title: 'Hajj Privilège',
        subtitle: 'Confort 5★ & conciergerie personnalisée',
        priceFromEur: 8999,
        badge: 'PRIVILÈGE',
        highlights: [
            'Hôtels 5★ à proximité immédiate du Haram',
            'Transferts dédiés et assistance prioritaire 24/7',
            'Accompagnement pas à pas sur la plateforme Nusuk',
            'Carnet de voyage & suivi logistique complet',
        ],
    },
];

export const MUSLIM_FRIENDLY_STAYS: MuslimFriendlyStay[] = [
    {
        id: 'stay-dubai',
        destination: 'Dubaï',
        tagline: 'Émirats Arabes Unis · Famille & Sérénité',
        description:
            'Hôtels haut de gamme, restauration halal certifiée, plages privées ou créneaux familiaux et découvertes culturelles.',
        imagePath: '/images/dest-dubai.png',
        highlights: ['Hôtels 4★/5★ sans alcool', 'Transferts privés', 'Combinable avec une Omra'],
    },
    {
        id: 'stay-oman',
        destination: 'Oman',
        tagline: 'Mascate & Fjords · Authenticité & Nature',
        description:
            'Un sultanat préservé entre mosquées majestueuses, wadis émeraude et hospitalité traditionnelle respectueuse de vos valeurs.',
        imagePath: '/images/dest-oman.png',
        highlights: ['Cadre familial apaisant', 'Circuits sur-mesure', 'Conciergerie francophone'],
    },
    {
        id: 'stay-jeddah',
        destination: 'Jeddah',
        tagline: 'Arabie Saoudite · Mer Rouge & Patrimoine',
        description:
            'Prolongez votre pèlerinage ou découvrez Al-Balad et la corniche de la Mer Rouge dans le confort et la sérénité.',
        imagePath: '/images/dest-jeddah.png',
        highlights: ['Extension post-Omra idéale', 'Hôtels bord de mer', 'Chauffeur à disposition'],
    },
];

export const VEHICLE_FLEET: VehicleOption[] = [
    {
        id: 'mercedes-classe-s',
        model: 'Mercedes Classe S',
        tier: 'PRESTIGE',
        typeLabel: 'Berline Prestige',
        passengers: '3 passagers',
        luggage: '3 bagages',
        description: 'Transferts aéroport Jeddah/Médine et trajets inter-villes en confort absolu.',
    },
    {
        id: 'range-rover',
        model: 'Range Rover',
        tier: 'PRESTIGE',
        typeLabel: 'SUV Prestige',
        passengers: '4 passagers',
        luggage: '4 bagages',
        description: 'Élégance et espace pour vos déplacements privés entre La Mecque et Médine.',
    },
    {
        id: 'cadillac-escalade',
        model: 'Cadillac Escalade',
        tier: 'PRESTIGE',
        typeLabel: 'SUV de Luxe',
        passengers: '6 passagers',
        luggage: '6 bagages',
        description: 'Grand volume VIP idéal pour les familles exigeantes avec bagages.',
    },
    {
        id: 'mercedes-classe-v',
        model: 'Mercedes Classe V',
        tier: 'STANDARD',
        typeLabel: 'Van Premium',
        passengers: '7 passagers',
        luggage: '7 bagages',
        description: 'La référence pour voyager ensemble en famille ou petit groupe.',
    },
    {
        id: 'hyundai-sonata',
        model: 'Hyundai Sonata',
        tier: 'STANDARD',
        typeLabel: 'Berline Confort',
        passengers: '3 passagers',
        luggage: '3 bagages',
        description: 'Solution fluide et accessible pour couple ou voyageur individuel.',
    },
    {
        id: 'nissan-patrol',
        model: 'Nissan Patrol',
        tier: 'STANDARD',
        typeLabel: 'SUV Famille',
        passengers: '6 passagers',
        luggage: '5 bagages',
        description: 'Confort routier et climatisation renforcée pour Ziyarat et transferts.',
    },
];

export const CLIENT_REVIEWS: ClientReview[] = [
    {
        id: 'rev-benali',
        author: 'Famille Benali',
        context: 'Lyon · Hajj',
        source: 'Témoignage client',
        rating: 5,
        quote:
            'Un accompagnement familial remarquable du premier rendez-vous à Saint-Fons jusqu’au retour à Lyon. Chaque étape a été gérée avec bienveillance.',
    },
    {
        id: 'rev-hamidi',
        author: 'Karim Hamidi',
        context: 'Saint-Fons · Hajj',
        source: 'Témoignage client',
        rating: 5,
        quote:
            'Sérieux, disponibilité et sérénité sur place. On sent une vraie équipe humaine qui prend soin de ses pèlerins comme de sa propre famille.',
    },
    {
        id: 'rev-manuella',
        author: 'Manuella Françoise',
        context: 'Voyage sur-mesure',
        source: 'Avis Google',
        rating: 5,
        quote:
            'Organisation irréprochable, écoute attentive et hôtels conformes à nos attentes. Je recommande Nusuk Alsalam les yeux fermés.',
    },
    {
        id: 'rev-hamou',
        author: 'M. Hamou',
        context: 'Omra en famille',
        source: 'Avis Google',
        rating: 5,
        quote:
            'Très bonne prise en charge de notre famille, transferts ponctuels et conseils précieux avant le départ.',
    },
    {
        id: 'rev-abderrahman',
        author: 'Abderrahman',
        context: 'Omra & Conciergerie',
        source: 'Avis Google',
        rating: 5,
        quote:
            'Réactivité exemplaire sur WhatsApp et suivi irréprochable tout au long du séjour aux Lieux Saints.',
    },
];

export const NusukInquirySchema = z.object({
    category: z.enum(['OMRA', 'HAJJ', 'SEJOUR_MUSLIM_FRIENDLY', 'LOCATION_VEHICULE']),
    formulaTitle: z.string().trim().min(2, 'Veuillez sélectionner une formule ou un service.').max(120),
    departureCity: z.string().trim().max(80).optional().default('Lyon (LYS)'),
    desiredDates: z.string().trim().max(120).optional().default(''),
    travelersCount: z.coerce.number().int().min(1, 'Minimum 1 voyageur.').max(30, 'Maximum 30 voyageurs.'),
    gender: z.enum(['M', 'F']).default('M'),
    firstName: z.string().trim().min(2, 'Veuillez indiquer votre prénom.').max(60),
    familyName: z.string().trim().min(2, 'Veuillez indiquer votre nom de famille.').max(60),
    phone: z
        .string()
        .trim()
        .min(8, 'Veuillez indiquer un numéro de téléphone / WhatsApp valide.')
        .max(25)
        .regex(/^[+\d\s().-]+$/, 'Format de téléphone invalide.'),
    email: z
        .string()
        .trim()
        .email('Format d’e-mail invalide.')
        .optional()
        .or(z.literal('')),
    remarks: z.string().trim().max(800).optional().default(''),
    consent: z.literal(true, {
        message: 'Veuillez accepter d’être recontacté par Nusuk Alsalam.',
    }),
    website: z.string().max(0, 'Requête invalide.').optional().default(''),
});

export type NusukInquiryInput = z.infer<typeof NusukInquirySchema>;

const CATEGORY_LABELS: Record<NusukInquiryCategory, string> = {
    OMRA: 'OMRA',
    HAJJ: 'HAJJ',
    SEJOUR_MUSLIM_FRIENDLY: 'SÉJOUR MUSLIM-FRIENDLY',
    LOCATION_VEHICULE: 'LOCATION VÉHICULE KSA',
};

export function formatEur(amount: number): string {
    return `${new Intl.NumberFormat('fr-FR').format(Math.round(amount))} €`;
}

export function buildNusukBackofficeMessage(input: NusukInquiryInput): string {
    const categoryLabel = CATEGORY_LABELS[input.category];
    const lines = [
        `[${BRAND_NAME.toUpperCase()} · DEVIS ${categoryLabel}]`,
        `Prestation : ${input.formulaTitle}`,
        `Ville de départ / lieu : ${input.departureCity || 'À confirmer'}`,
        input.desiredDates ? `Dates souhaitées : ${input.desiredDates}` : 'Dates souhaitées : Flexibles / À définir',
        `Voyageurs : ${input.travelersCount} personne(s)`,
        `Contact : ${input.firstName} ${input.familyName} (${input.gender === 'M' ? 'H' : 'F'})`,
        `Téléphone / WhatsApp : ${input.phone}`,
        input.email ? `E-mail : ${input.email}` : null,
        input.remarks ? `Précisions : ${input.remarks}` : null,
    ].filter(Boolean);

    return lines.join('\n');
}

export function buildNusukWhatsAppUrl(input: NusukInquiryInput): string {
    const categoryLabel = CATEGORY_LABELS[input.category];
    const text = [
        `Salam alaykoum ${BRAND_NAME},`,
        `Je souhaite recevoir un devis (${categoryLabel}) :`,
        `• Formule / Service : ${input.formulaTitle}`,
        input.departureCity ? `• Départ / Lieu : ${input.departureCity}` : null,
        input.desiredDates ? `• Dates souhaitées : ${input.desiredDates}` : null,
        `• Nombre de personnes : ${input.travelersCount}`,
        `• Nom : ${input.firstName} ${input.familyName}`,
        `• Téléphone : ${input.phone}`,
        input.remarks ? `• Précisions : ${input.remarks}` : null,
    ]
        .filter(Boolean)
        .join('\n');

    return `https://wa.me/${BRAND_WHATSAPP_RAW}?text=${encodeURIComponent(text)}`;
}
