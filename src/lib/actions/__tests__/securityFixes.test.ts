import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { signPilgrimCookie, verifyPilgrimCookie } from '@/lib/utils/authProtection';

const mockMaybeSingle = vi.fn();
const mockAdminCreateUser = vi.fn();
const mockSignInWithOtp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockCookieSet = vi.fn();

const mockAdminClient = {
    from: vi.fn(() => ({
        select: vi.fn(() => ({
            ilike: vi.fn(() => ({
                maybeSingle: mockMaybeSingle,
            })),
        })),
    })),
    auth: {
        admin: {
            createUser: mockAdminCreateUser,
        },
    },
};

const mockAnonClient = {
    from: vi.fn(() => {
        throw new Error('anon client must not read profiles');
    }),
    auth: {
        signInWithOtp: mockSignInWithOtp,
        verifyOtp: mockVerifyOtp,
        getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
    },
};

const createAdminClientMock = vi.fn(() => mockAdminClient);
const createClientMock = vi.fn(() => mockAnonClient);

vi.mock('@/utils/supabase/server', () => ({
    createAdminClient: () => createAdminClientMock(),
    createClient: () => createClientMock(),
}));

vi.mock('next/headers', () => ({
    cookies: vi.fn(() => ({
        get: vi.fn(() => undefined),
        set: mockCookieSet,
        delete: vi.fn(),
    })),
    headers: vi.fn(() => ({
        get: vi.fn(() => '127.0.0.1'),
    })),
}));

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
}));

describe('NOVA-GENIUS P0/P1 security fixes', () => {
    const origSecret = process.env.ADMIN_AUTH_SECRET;
    const origOpenRouter = process.env.OPENROUTER_API_KEY;

    beforeEach(() => {
        vi.clearAllMocks();
        process.env.ADMIN_AUTH_SECRET = 'test-hmac-secret-nusuk-2026-abcdef';
        delete process.env.OPENROUTER_API_KEY;
        mockMaybeSingle.mockResolvedValue({ data: { id: 'pilgrim-uuid-42', role: 'PILGRIM' }, error: null });
        mockAdminCreateUser.mockResolvedValue({ data: { user: { id: 'pilgrim-uuid-42' } }, error: null });
        mockSignInWithOtp.mockResolvedValue({ error: null });
        mockVerifyOtp.mockResolvedValue({ data: { session: { access_token: 'tok' } }, error: null });
    });

    afterEach(() => {
        if (origSecret === undefined) delete process.env.ADMIN_AUTH_SECRET;
        else process.env.ADMIN_AUTH_SECRET = origSecret;
        if (origOpenRouter === undefined) delete process.env.OPENROUTER_API_KEY;
        else process.env.OPENROUTER_API_KEY = origOpenRouter;
    });

    it('signPilgrimCookie and verifyPilgrimCookie accept valid signed cookies and reject raw/tampered values', () => {
        const id = 'a0000000-0000-4000-8000-000000000001';
        const signed = signPilgrimCookie(id);
        expect(signed).toContain('.');
        expect(verifyPilgrimCookie(signed)).toBe(id);

        // Reject raw unsigned UUID
        expect(verifyPilgrimCookie(id)).toBeNull();
        // Reject tampered signature
        const tampered = signed.slice(0, -1) + (signed.endsWith('0') ? '1' : '0');
        expect(verifyPilgrimCookie(tampered)).toBeNull();
        // Reject tampered payload with valid signature
        expect(verifyPilgrimCookie(`b0000000-0000-4000-8000-000000000002.${signed.split('.')[1]}`)).toBeNull();
        // Reject empty/null
        expect(verifyPilgrimCookie('')).toBeNull();
        expect(verifyPilgrimCookie(null)).toBeNull();
    });

    it('checkEmailRegistration and sendOtpToPilgrim query profiles via createAdminClient (not anon)', async () => {
        const { checkEmailRegistration, sendOtpToPilgrim, verifyPilgrimOtp } = await import('../auth');

        const checkRes = await checkEmailRegistration('  Pelerin@Example.com  ');
        expect(checkRes).toEqual({ allowed: true, role: 'PILGRIM' });
        expect(createAdminClientMock).toHaveBeenCalled();

        const otpRes = await sendOtpToPilgrim('  Pelerin@Example.com  ');
        expect(otpRes).toEqual({ success: true });
        expect(mockSignInWithOtp).toHaveBeenCalledWith({
            email: 'pelerin@example.com',
            options: { shouldCreateUser: false },
        });

        const verifyRes = await verifyPilgrimOtp('  Pelerin@Example.com  ', '123456');
        expect(verifyRes).toEqual({ success: true });
        expect(mockCookieSet).toHaveBeenCalledWith(
            'pilgrim_id',
            expect.stringMatching(/^pilgrim-uuid-42\.[a-f0-9]{32}$/),
            expect.objectContaining({ httpOnly: true, sameSite: 'strict' })
        );
    });

    it('extractFlightTicketOCR returns a clear error instead of fake TK1822 when OPENROUTER_API_KEY is missing', async () => {
        const authMod = await import('../auth');
        vi.spyOn(authMod, 'isAdminAuthenticated').mockResolvedValueOnce(true);

        const { extractFlightTicketOCR } = await import('../concierge');
        const mockFile = {
            name: 'billet.pdf',
            type: 'application/pdf',
            arrayBuffer: async () => new TextEncoder().encode('dummy pdf bytes').buffer,
        };
        const formData = {
            get: (key: string) => (key === 'ticket' ? mockFile : null),
        } as unknown as FormData;

        const res: any = await extractFlightTicketOCR(formData);
        expect(res.success).toBeUndefined();
        expect(res.data).toBeUndefined();
        expect(res.error).toMatch(/OPENROUTER_API_KEY/i);
    });
});
