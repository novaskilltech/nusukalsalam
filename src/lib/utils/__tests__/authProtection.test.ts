import { describe, it, expect, beforeEach } from 'vitest';
import { 
    checkLoginAttempts, 
    recordFailedAttempt, 
    resetLoginAttempts, 
    clearAllLoginAttempts,
    verifyPasswordTimingSafe,
    formatRemainingTimeFr,
    MAX_LOGIN_ATTEMPTS,
    LOCKOUT_DURATION_MS
} from '../authProtection';

describe('Auth Protection & Anti-Brute Force Utilities', () => {
    const testIp = '192.168.1.100';

    beforeEach(() => {
        clearAllLoginAttempts();
    });

    it('allows initial login attempt with 3 attempts remaining', () => {
        const check = checkLoginAttempts(testIp);
        expect(check.allowed).toBe(true);
        expect(check.remainingAttempts).toBe(MAX_LOGIN_ATTEMPTS);
    });

    it('records 1st and 2nd failed attempts without locking', () => {
        const fail1 = recordFailedAttempt(testIp);
        expect(fail1.locked).toBe(false);
        expect(fail1.attempts).toBe(1);
        expect(fail1.remainingAttempts).toBe(2);

        const fail2 = recordFailedAttempt(testIp);
        expect(fail2.locked).toBe(false);
        expect(fail2.attempts).toBe(2);
        expect(fail2.remainingAttempts).toBe(1);
    });

    it('locks out for 1 hour exactly on the 3rd failed attempt', () => {
        recordFailedAttempt(testIp); // 1
        recordFailedAttempt(testIp); // 2
        const fail3 = recordFailedAttempt(testIp); // 3

        expect(fail3.locked).toBe(true);
        expect(fail3.attempts).toBe(3);
        expect(fail3.remainingAttempts).toBe(0);
        expect(fail3.remainingLockoutMs).toBe(LOCKOUT_DURATION_MS);

        // Verification of subsequent check
        const check = checkLoginAttempts(testIp);
        expect(check.allowed).toBe(false);
        expect(check.remainingLockoutMs).toBeGreaterThan(0);
    });

    it('resets attempts back to 0 on successful login', () => {
        recordFailedAttempt(testIp);
        recordFailedAttempt(testIp);
        resetLoginAttempts(testIp);

        const check = checkLoginAttempts(testIp);
        expect(check.allowed).toBe(true);
        expect(check.remainingAttempts).toBe(MAX_LOGIN_ATTEMPTS);
    });

    it('verifies password using timing-safe comparison without errors', () => {
        expect(verifyPasswordTimingSafe('Secret123!', 'Secret123!')).toBe(true);
        expect(verifyPasswordTimingSafe('Wrong', 'Secret123!')).toBe(false);
        expect(verifyPasswordTimingSafe('', 'Secret123!')).toBe(false);
        expect(verifyPasswordTimingSafe('Secret123!', undefined)).toBe(false);
    });

    it('formats remaining lockout time accurately in French', () => {
        expect(formatRemainingTimeFr(60 * 60 * 1000)).toBe('1 heure(s)');
        expect(formatRemainingTimeFr(45 * 60 * 1000)).toBe('45 minute(s)');
        expect(formatRemainingTimeFr(30 * 1000)).toBe('1 minute(s)');
    });

    it('rejects session validation when no secret env var is configured', async () => {
        const prevSecret = process.env.ADMIN_AUTH_SECRET;
        const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const prevPwd = process.env.ADMIN_PASSWORD;
        delete process.env.ADMIN_AUTH_SECRET;
        delete process.env.SUPABASE_SERVICE_ROLE_KEY;
        delete process.env.ADMIN_PASSWORD;

        const { isValidSessionSecret, getAdminAuthSecret } = await import('../authProtection');
        expect(getAdminAuthSecret()).toBe('');
        expect(isValidSessionSecret('legacy_hardcoded_secret_must_be_rejected_001')).toBe(false);
        expect(isValidSessionSecret('legacy_hardcoded_secret_must_be_rejected_002')).toBe(false);

        if (prevSecret !== undefined) process.env.ADMIN_AUTH_SECRET = prevSecret;
        if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
        if (prevPwd !== undefined) process.env.ADMIN_PASSWORD = prevPwd;
    });

    it('validates active session secret properly when configured', async () => {
        const prevSecret = process.env.ADMIN_AUTH_SECRET;
        process.env.ADMIN_AUTH_SECRET = 'nusuk_test_secret_32_characters_minimum_valid';

        const { isValidSessionSecret, getAdminAuthSecret } = await import('../authProtection');
        const currentSecret = getAdminAuthSecret();
        expect(currentSecret).toBe('nusuk_test_secret_32_characters_minimum_valid');
        expect(isValidSessionSecret(currentSecret)).toBe(true);
        expect(isValidSessionSecret('invalid_short')).toBe(false);
        expect(isValidSessionSecret(null)).toBe(false);

        if (prevSecret !== undefined) {
            process.env.ADMIN_AUTH_SECRET = prevSecret;
        } else {
            delete process.env.ADMIN_AUTH_SECRET;
        }
    });
});
