import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockMaybeSingle = vi.fn();
const mockUpsert = vi.fn();
const mockSelect = vi.fn();
const mockEq = vi.fn();
const mockLimit = vi.fn();
const mockOrder = vi.fn();
const mockGetUser = vi.fn();

const mockAdminClient = {
    from: vi.fn(() => ({
        select: mockSelect,
        upsert: mockUpsert,
    })),
    auth: {
        getUser: mockGetUser,
    },
};

const mockAnonClient = {
    from: vi.fn(() => ({
        select: vi.fn(),
        upsert: vi.fn(),
    })),
    auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
    },
};

const createAdminClientMock = vi.fn(() => mockAdminClient);
const createClientMock = vi.fn(() => mockAnonClient);
const isAdminAuthenticatedMock = vi.fn(() => Promise.resolve(true));

vi.mock('@/utils/supabase/server', () => ({
    createAdminClient: () => createAdminClientMock(),
    createClient: () => createClientMock(),
}));

vi.mock('../auth', () => ({
    isAdminAuthenticated: () => isAdminAuthenticatedMock(),
}));

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
}));

vi.mock('next/headers', () => ({
    cookies: vi.fn(() => ({ get: vi.fn(), set: vi.fn() })),
    headers: vi.fn(() => ({ get: vi.fn(() => null) })),
}));

describe('Backoffice 500 regression fixes', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        isAdminAuthenticatedMock.mockResolvedValue(true);

        mockOrder.mockResolvedValue({ data: [], error: null });
        mockLimit.mockReturnValue({ maybeSingle: mockMaybeSingle });
        mockEq.mockImplementation(() => ({
            limit: mockLimit,
            maybeSingle: mockMaybeSingle,
            order: mockOrder,
        }));
        mockSelect.mockImplementation(() => ({
            eq: mockEq,
            order: mockOrder,
        }));
        mockUpsert.mockResolvedValue({ error: null });
        mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    });

    it('onboarding.ts ("use server") only exports async functions', async () => {
        const mod = await import('../onboarding');
        for (const [exportName, exportValue] of Object.entries(mod)) {
            expect(typeof exportValue, `Export "${exportName}" must be a function`).toBe('function');
        }
    });

    it('getAgencySettings and updateAgencySettings succeed when profiles table is empty', async () => {
        const { getAgencySettings, updateAgencySettings } = await import('../agency');

        // profiles lookup returns null (empty table), agency_settings lookup returns null
        mockMaybeSingle
            .mockResolvedValueOnce({ data: null, error: null })
            .mockResolvedValueOnce({ data: null, error: null });

        const settings = await getAgencySettings();
        expect(settings).toBeNull();
        expect(createAdminClientMock).toHaveBeenCalled();
        expect(createClientMock).not.toHaveBeenCalled();
        expect(mockGetUser).not.toHaveBeenCalled();

        // updateAgencySettings falls back to DEFAULT_AGENCY_ID
        mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
        const result = await updateAgencySettings('PER_ROOM');
        expect(result).toEqual({ success: true });
        expect(mockUpsert).toHaveBeenCalledWith(
            expect.objectContaining({
                agency_id: '00000000-0000-0000-0000-000000000000',
                pricing_mode: 'PER_ROOM',
            })
        );
    });

    it('getAgencyFlights, getAgencyHotels, and getAssistanceRequestsAction use createAdminClient when admin is authenticated', async () => {
        const { getAgencyFlights, getAgencyHotels, getAssistanceRequestsAction } = await import('../logistics');

        // getAgencyFlights
        mockMaybeSingle.mockResolvedValueOnce({ data: { id: 'admin-1' }, error: null });
        mockOrder.mockResolvedValueOnce({ data: [{ id: 'fl-1', flight_segments: [] }], error: null });
        const flights = await getAgencyFlights();
        expect(flights).toEqual([{ id: 'fl-1', flight_segments: [] }]);
        expect(createAdminClientMock).toHaveBeenCalled();
        expect(createClientMock).not.toHaveBeenCalled();

        vi.clearAllMocks();
        // getAgencyHotels
        mockMaybeSingle.mockResolvedValueOnce({ data: { id: 'admin-1' }, error: null });
        mockEq.mockImplementationOnce(() => ({
            limit: mockLimit,
            maybeSingle: mockMaybeSingle,
            order: mockOrder,
        }));
        mockEq.mockResolvedValueOnce({ data: [{ id: 'hot-1', rooms: [] }], error: null });
        const hotels = await getAgencyHotels();
        expect(hotels).toEqual([{ id: 'hot-1', rooms: [] }]);
        expect(createAdminClientMock).toHaveBeenCalled();
        expect(createClientMock).not.toHaveBeenCalled();

        vi.clearAllMocks();
        // getAssistanceRequestsAction
        mockOrder.mockResolvedValueOnce({ data: [], error: null });
        mockSelect.mockImplementationOnce(() => ({
            order: mockOrder,
        }));
        mockSelect.mockResolvedValueOnce({ data: [], error: null });
        const res = await getAssistanceRequestsAction();
        expect(res).toEqual({ success: true, requests: [] });
        expect(createAdminClientMock).toHaveBeenCalled();
        expect(createClientMock).not.toHaveBeenCalled();
    });
});
