import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

function timingSafeEqualStr(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
}

async function getExpectedAdminSecretEdge(): Promise<string> {
    const direct = process.env.ADMIN_AUTH_SECRET?.trim();
    if (direct) return direct;

    const seed = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.ADMIN_PASSWORD;
    if (!seed || seed.trim() === '') return '';

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(seed),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign(
        'HMAC',
        key,
        encoder.encode('nusuk_alsalam_admin_session_v1')
    );
    return Array.from(new Uint8Array(sig))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

export async function middleware(request: NextRequest) {
    const response = NextResponse.next();

    const isDev = process.env.NODE_ENV === 'development';

    // 1. CONTENT SECURITY POLICY (CSP)
    // Permet de restreindre d'où les scripts, styles et images peuvent être chargés.
    const cspHeader = `
    default-src 'self';
    script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval'" : ''} https://*.supabase.co https://vercel.live https://*.vercel.live;
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
    img-src 'self' blob: data: https://*.supabase.co https://vercel.live https://*.vercel.live;
    font-src 'self' https://fonts.gstatic.com https://vercel.live https://*.vercel.live;
    connect-src 'self' data: ws: wss: ${isDev ? 'http://localhost:* ws://localhost:*' : ''} https://*.supabase.co https://*.vercel.live wss://*.vercel.live wss://*.pusher.com wss://ws-us3.pusher.com;
    frame-src 'self' https://vercel.live https://*.vercel.live;
    object-src 'none';
    base-uri 'self';
    form-action 'self';
    frame-ancestors 'none';
    ${isDev ? '' : 'block-all-mixed-content; upgrade-insecure-requests;'}
  `.replace(/\s{2,}/g, ' ').trim();

    response.headers.set('Content-Security-Policy', cspHeader);

    // 2. AUTRES EN-TÊTES DE SÉCURITÉ (Baseline OWASP)
    response.headers.set('X-DNS-Prefetch-Control', 'on');
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    response.headers.set('X-Frame-Options', 'DENY'); // Empêche le Clickjacking
    response.headers.set('X-Content-Type-Options', 'nosniff'); // Empêche le MIME sniffing
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');

    // 3. PROTECTION DU BACKOFFICE (Admin Gate — validation cryptographique réelle)
    const { pathname } = request.nextUrl;
    if (pathname.startsWith('/backoffice')) {
        if (pathname !== '/backoffice/login') {
            const session = request.cookies.get('nusuk_admin_session')?.value || '';
            const expectedSecret = await getExpectedAdminSecretEdge();
            const isValid = Boolean(
                expectedSecret &&
                session.length >= 10 &&
                timingSafeEqualStr(session, expectedSecret)
            );
            if (!isValid) {
                const redirectRes = NextResponse.redirect(new URL('/backoffice/login', request.url));
                if (session) {
                    redirectRes.cookies.delete('nusuk_admin_session');
                }
                return redirectRes;
            }
        }
    }

    // 4. LOGIQUE DE RATE LIMITING (Headers indicateurs)
    response.headers.set('X-RateLimit-Limit', '100');

    return response;
}

// Configuration du matcher : applique la sécurité à toutes les routes y compris /api/
// en excluant uniquement les assets statiques et images
export const config = {
    matcher: [
        /*
         * Match all request paths except for:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - .well-known (browser / devtools requests)
         */
        '/((?!_next/static|_next/image|favicon.ico|.well-known).*)',
    ],
};
