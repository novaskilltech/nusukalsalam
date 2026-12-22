import { describe, it, expect } from 'vitest';
import {
    OMRA_PACKAGES,
    HAJJ_PACKAGES,
    MUSLIM_FRIENDLY_STAYS,
    VEHICLE_FLEET,
    NusukInquirySchema,
    buildNusukBackofficeMessage,
    buildNusukWhatsAppUrl,
} from '../nusukOffers';

describe('Nusuk Alsalam catalog & quote helpers', () => {
    it('exposes expected Omra, Hajj, Stays, and 6-vehicle fleet data', () => {
        expect(OMRA_PACKAGES.map((p) => p.priceFromEur)).toEqual([999, 1199, 1690]);
        expect(HAJJ_PACKAGES.map((p) => p.priceFromEur)).toEqual([4999, 8999]);
        expect(MUSLIM_FRIENDLY_STAYS.map((s) => s.destination)).toEqual(['Dubaï', 'Oman', 'Jeddah']);
        expect(VEHICLE_FLEET).toHaveLength(6);
        expect(VEHICLE_FLEET.filter((v) => v.tier === 'PRESTIGE')).toHaveLength(3);
        expect(VEHICLE_FLEET.filter((v) => v.tier === 'STANDARD')).toHaveLength(3);
    });

    it('validates inquiry payload via Zod and rejects missing consent or honeypot', () => {
        const valid = NusukInquirySchema.safeParse({
            category: 'OMRA',
            formulaTitle: 'Omra Premium',
            departureCity: 'Lyon (LYS)',
            desiredDates: 'Décembre 2026',
            travelersCount: 2,
            gender: 'M',
            firstName: 'Youssef',
            familyName: 'Mansouri',
            phone: '+33 6 12 34 56 78',
            email: '',
            remarks: 'Proche Haram svp',
            consent: true,
            website: '',
        });
        expect(valid.success).toBe(true);

        const bot = NusukInquirySchema.safeParse({
            category: 'OMRA',
            formulaTitle: 'Omra Standard',
            travelersCount: 1,
            gender: 'M',
            firstName: 'Bot',
            familyName: 'Test',
            phone: '0600000000',
            consent: true,
            website: 'http://spam.invalid',
        });
        expect(bot.success).toBe(false);
    });

    it('formats Backoffice summary and WhatsApp URL targeting +33 7 58 26 80 44', () => {
        const input = NusukInquirySchema.parse({
            category: 'LOCATION_VEHICULE',
            formulaTitle: 'Mercedes Classe V',
            departureCity: 'Jeddah Aéroport',
            desiredDates: '10 au 20 Janvier 2027',
            travelersCount: 6,
            gender: 'F',
            firstName: 'Amina',
            familyName: 'Benali',
            phone: '+33 7 58 26 80 44',
            email: 'amina@example.com',
            remarks: 'Avec chauffeur francophone si possible',
            consent: true,
            website: '',
        });

        const msg = buildNusukBackofficeMessage(input);
        expect(msg).toContain('NUSUK ALSALAM');
        expect(msg).toContain('LOCATION VÉHICULE KSA');
        expect(msg).toContain('Mercedes Classe V');
        expect(msg).toContain('6 personne(s)');

        const waUrl = buildNusukWhatsAppUrl(input);
        expect(waUrl).toContain('https://wa.me/33758268044?text=');
        expect(decodeURIComponent(waUrl)).toContain('Mercedes Classe V');
    });
});
