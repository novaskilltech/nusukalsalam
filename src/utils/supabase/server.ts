import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'

import { createClient as createSupabaseClient } from '@supabase/supabase-js'

export function hasSupabaseConfig(): boolean {
    return Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
        !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-new-nusuk-project')
    )
}

export function hasSupabaseAdminConfig(): boolean {
    return Boolean(
        hasSupabaseConfig() &&
        process.env.SUPABASE_SERVICE_ROLE_KEY &&
        !process.env.SUPABASE_SERVICE_ROLE_KEY.includes('your-new-supabase')
    )
}

export function createClient() {
    const cookieStore = cookies()

    if (!hasSupabaseConfig()) {
        throw new Error('Configuration Supabase manquante (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).')
    }

    return createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                get(name: string) {
                    return cookieStore.get(name)?.value
                },
                set(name: string, value: string, options: CookieOptions) {
                    try {
                        cookieStore.set({ name, value, ...options })
                    } catch {
                        // Ignore when called from a Server Component
                    }
                },
                remove(name: string, options: CookieOptions) {
                    try {
                        cookieStore.set({ name, value: '', ...options })
                    } catch {
                        // Ignore when called from a Server Component
                    }
                },
            },
        }
    )
}

export function createAdminClient() {
    if (!hasSupabaseAdminConfig()) {
        throw new Error('Configuration Supabase Admin manquante (SUPABASE_SERVICE_ROLE_KEY).')
    }

    return createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
}
