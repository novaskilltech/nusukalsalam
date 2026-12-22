import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updatePilgrimAction, toggleGroupFeaturedAction, getFeaturedGroupAction, getPilgrimsList, exportAllPilgrimsDataAction, submitNusukInquiryAction } from '../concierge';
import { createClient, createAdminClient } from '@/utils/supabase/server';
import { isAdminAuthenticated } from '../auth';
import { revalidatePath } from 'next/cache';

// Mock Supabase Server Utils
vi.mock('@/utils/supabase/server', () => {
    const mockSupabase = {
        from: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        neq: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    return {
        createClient: vi.fn(() => mockSupabase),
        createAdminClient: vi.fn(() => mockSupabase),
    };
});

// Mock Auth Check
vi.mock('../auth', () => ({
    isAdminAuthenticated: vi.fn(() => Promise.resolve(true))
}));

// Mock Next.js Cache Revalidation
vi.mock('next/cache', () => ({
    revalidatePath: vi.fn()
}));

describe('updatePilgrimAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should successfully update profile and pilgrim information', async () => {
        const mockSupabase = createClient();
        const eqMock = vi.fn().mockResolvedValue({ error: null });
        const updateMock = vi.fn().mockReturnValue({ eq: eqMock });
        
        mockSupabase.from = vi.fn().mockReturnValue({
            update: updateMock
        });

        const result = await updatePilgrimAction('pilgrim-123', {
            firstName: 'Ahmad',
            familyName: 'Siddiq',
            gender: 'M',
            email: 'ahmad@example.com',
            groupId: 'group-456'
        });

        expect(result).toEqual({ success: true });
        expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
        expect(mockSupabase.from).toHaveBeenCalledWith('pilgrims');
        expect(revalidatePath).toHaveBeenCalledWith('/backoffice/concierge');
    });

    it('should handle empty email as null to prevent constraint violation', async () => {
        const mockSupabase = createClient();
        const eqMock = vi.fn().mockResolvedValue({ error: null });
        const updateMock = vi.fn().mockReturnValue({ eq: eqMock });
        
        mockSupabase.from = vi.fn().mockReturnValue({
            update: updateMock
        });

        const result = await updatePilgrimAction('pilgrim-123', {
            firstName: 'Fatima',
            familyName: 'Zahra',
            gender: 'F',
            email: '', // Empty email
            groupId: undefined
        });

        expect(result).toEqual({ success: true });
        // Email check
        expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({
            email: null
        }));
    });
});

describe('toggleGroupFeaturedAction & getFeaturedGroupsAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should set group as featured without unsetting others', async () => {
        const mockSupabase = createAdminClient();
        const updateMock = vi.fn().mockReturnThis();
        const eqMock = vi.fn().mockResolvedValue({ error: null });
        
        mockSupabase.from = vi.fn().mockReturnValue({
            update: updateMock,
            eq: eqMock
        });

        const result = await toggleGroupFeaturedAction('group-123', true);

        expect(result).toEqual({ success: true, isFeatured: true });
        expect(mockSupabase.from).toHaveBeenCalledWith('groups');
        expect(revalidatePath).toHaveBeenCalledWith('/');
        expect(revalidatePath).toHaveBeenCalledWith('/backoffice/groups');
    });

    it('should unset featured status for a group', async () => {
        const mockSupabase = createAdminClient();
        const updateMock = vi.fn().mockReturnThis();
        const eqMock = vi.fn().mockResolvedValue({ error: null });

        mockSupabase.from = vi.fn().mockReturnValue({
            update: updateMock,
            eq: eqMock
        });

        const result = await toggleGroupFeaturedAction('group-123', false);

        expect(result).toEqual({ success: true, isFeatured: false });
        expect(mockSupabase.from).toHaveBeenCalledWith('groups');
    });

    it('should fetch featured groups for the carousel', async () => {
        const mockSupabase = createClient();
        const selectMock = vi.fn().mockReturnThis();
        const eqMock = vi.fn().mockReturnThis();
        const inMock = vi.fn().mockReturnThis();
        const orderMock = vi.fn().mockResolvedValue({
            data: [
                { id: 'grp-1', name: 'OMRA PARIS', is_featured: true, departure_date: '2026-05-01' },
                { id: 'grp-2', name: 'OMRA LYON', is_featured: true, departure_date: '2026-05-15' }
            ],
            error: null
        });

        mockSupabase.from = vi.fn().mockImplementation((table: string) => {
            if (table === 'groups') {
                return {
                    select: selectMock,
                    eq: eqMock,
                    in: inMock,
                    order: orderMock
                };
            }
            if (table === 'group_hotel_stays') {
                return {
                    select: vi.fn().mockReturnThis(),
                    in: vi.fn().mockResolvedValue({ data: [], error: null })
                };
            }
            return mockSupabase;
        });

        const { getFeaturedGroupsAction } = await import('../concierge');
        const res = await getFeaturedGroupsAction();

        expect(res.success).toBe(true);
        expect(res.groups).toBeDefined();
        expect(res.groups?.length).toBe(2);
    });

    it('should fetch groups sorted chronologically by departure_date', async () => {
        const mockSupabase = createClient();
        const selectMock = vi.fn().mockReturnThis();
        const orderSecondaryMock = vi.fn().mockResolvedValue({
            data: [
                { id: 'g1', name: 'OMRA LYON', departure_date: '2026-05-01', status: 'En préparation' },
                { id: 'g2', name: 'OMRA PARIS', departure_date: '2026-06-01', status: 'En préparation' }
            ],
            error: null
        });
        const orderMock = vi.fn().mockReturnValue({
            order: orderSecondaryMock
        });

        mockSupabase.from = vi.fn().mockReturnValue({
            select: selectMock.mockReturnValue({
                order: orderMock
            })
        });

        const { getGroups } = await import('../concierge');
        const res = await getGroups();

        expect(mockSupabase.from).toHaveBeenCalledWith('groups');
        expect(selectMock).toHaveBeenCalledWith('id, name, departure_date, status');
        expect(orderMock).toHaveBeenCalledWith('departure_date', { ascending: true });
        expect(orderSecondaryMock).toHaveBeenCalledWith('name', { ascending: true });
        expect(res.length).toBe(2);
        expect(res[0].name).toBe('OMRA LYON');
    });
});

describe('getPilgrimsList', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should query unassigned pilgrims using is(pilgrims.group_id, null) when groupId is UNASSIGNED', async () => {
        const mockSupabase = createClient();
        const selectMock = vi.fn().mockReturnThis();
        const eqMock = vi.fn().mockReturnThis();
        const isMock = vi.fn().mockResolvedValue({
            data: [
                {
                    id: 'p-1',
                    full_name: 'Test Pilgrim',
                    email: 'test@example.com',
                    role: 'PILGRIM',
                    pilgrims: { id: 'p-1', group_id: null, groups: null }
                }
            ],
            error: null
        });

        mockSupabase.from = vi.fn().mockReturnValue({
            select: selectMock.mockReturnValue({
                eq: eqMock.mockReturnValue({
                    is: isMock
                })
            })
        });

        const list = await getPilgrimsList({ groupId: 'UNASSIGNED' });

        expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
        expect(isMock).toHaveBeenCalledWith('pilgrims.group_id', null);
        expect(list.length).toBe(1);
        expect(list[0].group_name).toBe('Sans Groupe');
    });

    it('should query specific group using eq(pilgrims.group_id, id) when regular groupId is passed', async () => {
        const mockSupabase = createClient();
        const selectMock = vi.fn().mockReturnThis();
        const eqRoleMock = vi.fn().mockReturnThis();
        const eqGroupMock = vi.fn().mockResolvedValue({
            data: [
                {
                    id: 'p-2',
                    full_name: 'Group Pilgrim',
                    email: 'group@example.com',
                    role: 'PILGRIM',
                    pilgrims: { id: 'p-2', group_id: 'grp-999', groups: { name: 'Groupe Médine' } }
                }
            ],
            error: null
        });

        mockSupabase.from = vi.fn().mockReturnValue({
            select: selectMock.mockReturnValue({
                eq: eqRoleMock.mockReturnValue({
                    eq: eqGroupMock
                })
            })
        });

        const list = await getPilgrimsList({ groupId: 'grp-999' });

        expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
        expect(eqGroupMock).toHaveBeenCalledWith('pilgrims.group_id', 'grp-999');
        expect(list.length).toBe(1);
        expect(list[0].group_name).toBe('Groupe Médine');
    });
});

describe('exportAllPilgrimsDataAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should return error if user is not admin authenticated', async () => {
        vi.mocked(isAdminAuthenticated).mockResolvedValueOnce(false);

        const result = await exportAllPilgrimsDataAction();

        expect(result.success).toBe(false);
        expect(result.error).toContain('Non autorisé');
    });

    it('should successfully export pilgrims with family relationships and group logistics', async () => {
        vi.mocked(isAdminAuthenticated).mockResolvedValueOnce(true);
        const mockSupabase = createClient();

        const mockProfiles = [
            {
                id: 'head-1',
                full_name: 'Ahmad Al-Faruq',
                first_name: 'Ahmad',
                family_name: 'Al-Faruq',
                gender: 'M',
                email: 'ahmad@example.com',
                phone: '+33612345678',
                address: '10 Rue de la Paix',
                postal_code: '75001',
                city: 'Paris',
                invoice_number: 'FAC-2026-001',
                visa_status: 'APPROVED',
                checkin_done: true,
                created_at: '2026-09-01T10:00:00Z',
                pilgrims: {
                    id: 'head-1',
                    group_id: 'grp-1',
                    family_head_id: null,
                    requested_room_type: 'DOUBLE',
                    has_breakfast: true,
                    package_price: 2600
                }
            },
            {
                id: 'member-2',
                full_name: 'Fatima Al-Faruq',
                first_name: 'Fatima',
                family_name: 'Al-Faruq',
                gender: 'F',
                email: 'fatima@example.com',
                phone: '+33687654321',
                address: '10 Rue de la Paix',
                postal_code: '75001',
                city: 'Paris',
                invoice_number: 'FAC-2026-002',
                visa_status: 'APPROVED',
                checkin_done: false,
                created_at: '2026-09-01T10:05:00Z',
                pilgrims: {
                    id: 'member-2',
                    group_id: 'grp-1',
                    family_head_id: 'head-1',
                    requested_room_type: 'DOUBLE',
                    has_breakfast: true,
                    package_price: 2600
                }
            }
        ];

        const mockGroups = [
            {
                id: 'grp-1',
                name: 'Groupe Toussaint Prestige',
                departure_date: '2026-10-24',
                status: 'En préparation',
                price: 2600,
                flight_type: 'DIRECT',
                formula_type: 'CONFORT'
            }
        ];

        const mockLogistics = [
            {
                group_id: 'grp-1',
                flight_departure_id: 'fl-dep-1',
                flight_return_id: 'fl-ret-1'
            }
        ];

        const mockFlights = [
            {
                id: 'fl-dep-1',
                flight_segments: [
                    {
                        departure_airport: 'CDG',
                        arrival_airport: 'JED',
                        departure_time: '2026-10-24T12:00:00Z',
                        arrival_time: '2026-10-24T18:00:00Z',
                        flight_number: 'SV142',
                        airline: 'Saudia',
                        sequence_order: 0
                    }
                ]
            },
            {
                id: 'fl-ret-1',
                flight_segments: [
                    {
                        departure_airport: 'MED',
                        arrival_airport: 'CDG',
                        departure_time: '2026-11-04T14:00:00Z',
                        arrival_time: '2026-11-04T19:00:00Z',
                        flight_number: 'SV143',
                        airline: 'Saudia',
                        sequence_order: 0
                    }
                ]
            }
        ];

        mockSupabase.from = vi.fn((table: string) => {
            if (table === 'profiles') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({ data: mockProfiles, error: null })
                    })
                } as any;
            }
            if (table === 'groups') {
                return {
                    select: vi.fn().mockResolvedValue({ data: mockGroups, error: null })
                } as any;
            }
            if (table === 'group_logistics') {
                return {
                    select: vi.fn().mockResolvedValue({ data: mockLogistics, error: null })
                } as any;
            }
            if (table === 'flights') {
                return {
                    select: vi.fn().mockReturnValue({
                        in: vi.fn().mockResolvedValue({ data: mockFlights, error: null })
                    })
                } as any;
            }
            return {
                select: vi.fn().mockResolvedValue({ data: [], error: null })
            } as any;
        });

        const result = await exportAllPilgrimsDataAction();

        expect(result.success).toBe(true);
        expect(result.total_count).toBe(2);
        expect(result.pilgrims).toBeDefined();

        const p1 = result.pilgrims![0];
        const p2 = result.pilgrims![1];

        // Vérification pèlerin 1 (Chef de famille)
        expect(p1.id).toBe('head-1');
        expect(p1.gender).toBe('Homme');
        expect(p1.group_name).toBe('Groupe Toussaint Prestige');
        expect(p1.departure_date).toBe('2026-10-24');
        expect(p1.departure_airport).toBe('CDG');
        expect(p1.is_family_head).toBe(true);
        expect(p1.family_role).toBe('Chef de famille');
        expect(p1.family_size).toBe(2);
        expect(p1.family_members).toContain('Fatima Al-Faruq');

        // Vérification pèlerin 2 (Membre rattaché)
        expect(p2.id).toBe('member-2');
        expect(p2.gender).toBe('Femme');
        expect(p2.is_family_head).toBe(false);
        expect(p2.family_role).toBe('Accompagnateur / Membre rattaché');
        expect(p2.family_head_name).toBe('Ahmad Al-Faruq');
        expect(p2.family_size).toBe(2);
        expect(p2.departure_date).toBe('2026-10-24');
    });
});

describe('submitNusukInquiryAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('enregistre la demande de devis Nusuk Alsalam dans registration_requests (même sans e-mail) et retourne le lien WhatsApp', async () => {
        const mockSupabase = createClient();
        const insertMock = vi.fn().mockResolvedValue({ error: null });

        mockSupabase.from = vi.fn((table: string) => {
            if (table === 'registration_requests') {
                return {
                    insert: insertMock,
                    select: vi.fn().mockReturnValue({
                        ilike: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                        }),
                    }),
                } as any;
            }
            return {
                select: vi.fn().mockReturnValue({
                    ilike: vi.fn().mockReturnValue({
                        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                    }),
                }),
            } as any;
        });

        const res = await submitNusukInquiryAction({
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
            remarks: 'Hôtel proche Haram',
            consent: true,
            website: '',
        });

        expect(res.success).toBe(true);
        expect(res.whatsappUrl).toBeDefined();
        expect(res.whatsappUrl).toContain('https://wa.me/33758268044?text=');
        expect(insertMock).toHaveBeenCalledTimes(1);

        const insertedPayload = insertMock.mock.calls[0][0];
        expect(insertedPayload.first_name).toBe('Youssef');
        expect(insertedPayload.family_name).toBe('Mansouri');
        expect(insertedPayload.email).toMatch(/@devis\.nusukalsalam\.local$/);
        expect(insertedPayload.message).toContain('Omra Premium');
        expect(insertedPayload.message).toContain('Lyon (LYS)');
    });

    it('rejette immédiatement une soumission contenant le champ honeypot anti-spam', async () => {
        const res = await submitNusukInquiryAction({
            category: 'OMRA',
            formulaTitle: 'Omra Standard',
            departureCity: 'Lyon (LYS)',
            desiredDates: '',
            travelersCount: 1,
            gender: 'F',
            firstName: 'Bot',
            familyName: 'Spam',
            phone: '+33600000000',
            email: 'bot@spam.com',
            remarks: '',
            consent: true,
            website: 'https://spam-link.example',
        });

        expect(res.success).toBeUndefined();
        expect(res.error).toBeDefined();
    });
});



