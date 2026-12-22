import { describe, it, expect } from 'vitest';
import {
    formatPhoneForWhatsApp,
    getWhatsAppUrl,
    getWhatsAppWebUrl,
    formatDisplayPhone,
    getGroupInquiryWhatsAppUrl,
    getAgencyContactWhatsAppUrl,
    getFlyerWhatsAppUrl,
    AGENCY_WHATSAPP_PHONE,
} from '../phone';

describe('Phone formatting utilities for WhatsApp (Nusuk Alsalam)', () => {
    it('converts French 10-digit mobile numbers (06/07) to international E.164', () => {
        expect(formatPhoneForWhatsApp('0758268044', 'Française')).toBe('33758268044');
        expect(formatPhoneForWhatsApp('06 15 36 83 39', 'Française')).toBe('33615368339');
        expect(formatPhoneForWhatsApp('+33679525730', 'Française')).toBe('33679525730');
        expect(formatPhoneForWhatsApp('0033 7 80 20 72 16', 'Française')).toBe('33780207216');
    });

    it('handles country prefixes according to nationality', () => {
        expect(formatPhoneForWhatsApp('0666270528', 'Marocaine')).toBe('212666270528');
        expect(formatPhoneForWhatsApp('0550123456', 'Algérienne')).toBe('213550123456');
    });

    it('generates correct WhatsApp API URL and Web URL', () => {
        const url = getWhatsAppUrl('0758268044', 'Salam alaykoum', 'Française');
        expect(url).toContain('api.whatsapp.com/send?phone=33758268044');
        expect(url).toContain('text=Salam%20alaykoum');

        const webUrl = getWhatsAppWebUrl('0758268044', 'Salam', 'Française');
        expect(webUrl).toContain('web.whatsapp.com/send?phone=33758268044');
    });

    it('formats display phone numbers nicely', () => {
        expect(formatDisplayPhone('0758268044', 'Française')).toBe('+33 7 58 26 80 44');
    });

    it('generates correct WhatsApp URL for group inquiry targeting Nusuk Alsalam (+33 7 58 26 80 44)', () => {
        expect(AGENCY_WHATSAPP_PHONE).toBe('33758268044');
        const url = getGroupInquiryWhatsAppUrl({
            name: 'OMRA LYON DECEMBRE',
            departure_date: '2026-12-08T00:00:00.000Z',
            airport: 'LYON',
        });
        expect(url).toContain('api.whatsapp.com/send?phone=33758268044');
        expect(url).toContain('OMRA%20LYON%20DECEMBRE');
        expect(url).toContain('Nusuk%20Alsalam');
    });

    it('generates correct WhatsApp URL for general agency contact', () => {
        const url = getAgencyContactWhatsAppUrl('Hajj Sérénité');
        expect(url).toContain('api.whatsapp.com/send?phone=33758268044');
        const decoded = decodeURIComponent(url);
        expect(decoded).toContain('Nusuk Alsalam');
        expect(decoded).toContain('Hajj Sérénité');
    });

    it('generates flyer WhatsApp URL pointing to nusukalsalam.com', () => {
        const url = getFlyerWhatsAppUrl({
            id: 'omra-premium',
            title: 'Omra Premium',
            airport: 'Lyon',
            dates: 'Décembre 2026',
            price: '1 199 €',
        });
        const decoded = decodeURIComponent(url);
        expect(decoded).toContain('https://nusukalsalam.com/offres/omra-premium');
    });
});
