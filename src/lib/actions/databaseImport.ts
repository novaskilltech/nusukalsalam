'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/utils/supabase/server';
import { isAdminAuthenticated } from './auth';
import {
    parseAndValidateImportContent,
    type DuplicateStrategy,
    type ImportEntityType,
} from '@/lib/utils/databaseImport';

const DEFAULT_AGENCY_ID = '00000000-0000-0000-0000-000000000000';

export interface EntityPreviewSummary {
    entity: ImportEntityType;
    validCount: number;
    toCreate: number;
    toUpdate: number;
    toSkip: number;
    sampleLabels: string[];
}

export interface ImportPreviewResult {
    success: boolean;
    error?: string;
    summaries?: EntityPreviewSummary[];
    errors?: { entity: ImportEntityType; rowIndex: number; message: string }[];
    totalToWrite?: number;
}

export interface EntityExecutionSummary {
    entity: ImportEntityType;
    created: number;
    updated: number;
    skipped: number;
    failed: number;
}

export interface ImportExecutionResult {
    success: boolean;
    error?: string;
    summaries?: EntityExecutionSummary[];
    errors?: { entity: ImportEntityType; rowIndex: number; message: string }[];
}

function normKey(s: string | null | undefined): string {
    return (s || '').trim().toLowerCase();
}

function flightSignature(type: string, segments: { flight_number?: string; departure_time?: string }[]): string {
    const first = segments?.[0];
    const depDay = (first?.departure_time || '').slice(0, 16);
    return `${normKey(type)}|${normKey(first?.flight_number)}|${depDay}`;
}

async function resolveAgencyId(supabase: ReturnType<typeof createAdminClient>): Promise<string> {
    const { data: adminProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', 'SUPER_ADMIN')
        .limit(1)
        .maybeSingle();
    return adminProfile?.id || DEFAULT_AGENCY_ID;
}

async function fetchExistingLookups(supabase: ReturnType<typeof createAdminClient>) {
    const [groupsRes, hotelsRes, flightsRes, profilesRes, hajjRes] = await Promise.all([
        supabase.from('groups').select('id, name'),
        supabase.from('hotels').select('id, name, city'),
        supabase.from('flights').select('id, type, flight_segments(flight_number, departure_time, sequence_order)'),
        supabase.from('profiles').select('id, email').eq('role', 'PILGRIM'),
        supabase.from('hajj_requests').select('id, email, hajj_year'),
    ]);

    const groupByName = new Map<string, string>();
    for (const g of groupsRes.data || []) {
        if (g.name) groupByName.set(normKey(g.name), g.id);
    }

    const hotelByKey = new Map<string, string>();
    for (const h of hotelsRes.data || []) {
        if (h.name && h.city) hotelByKey.set(`${normKey(h.name)}|${normKey(h.city)}`, h.id);
    }

    const flightBySig = new Map<string, string>();
    for (const f of (flightsRes.data || []) as any[]) {
        const segs = Array.isArray(f.flight_segments)
            ? [...f.flight_segments].sort((a, b) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0))
            : [];
        if (segs.length > 0) {
            flightBySig.set(flightSignature(f.type, segs), f.id);
        }
    }

    const pilgrimByEmail = new Map<string, string>();
    for (const p of profilesRes.data || []) {
        if (p.email) pilgrimByEmail.set(normKey(p.email), p.id);
    }

    const hajjByKey = new Map<string, string>();
    for (const hr of hajjRes.data || []) {
        if (hr.email) hajjByKey.set(`${normKey(hr.email)}|${hr.hajj_year}`, hr.id);
    }

    return { groupByName, hotelByKey, flightBySig, pilgrimByEmail, hajjByKey };
}

/**
 * Étape 1 (Dry-Run obligatoire) : valide le fichier CSV/JSON et calcule exactement
 * les créations, mises à jour, doublons ignorés et erreurs sans rien écrire en base.
 */
export async function previewDatabaseImportAction(params: {
    content: string;
    format: 'csv' | 'json';
    targetEntity?: ImportEntityType;
    duplicateStrategy: DuplicateStrategy;
}): Promise<ImportPreviewResult> {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
        return { success: false, error: 'Non autorisé. Accès réservé aux administrateurs.' };
    }

    const bundle = parseAndValidateImportContent({
        content: params.content,
        format: params.format,
        targetEntity: params.targetEntity,
    });

    const supabase = createAdminClient();
    const lookups = await fetchExistingLookups(supabase);
    const strat = params.duplicateStrategy;

    const summaries: EntityPreviewSummary[] = [];

    // 1. Groups
    if (bundle.groups.length > 0) {
        let toCreate = 0;
        let toUpdate = 0;
        let toSkip = 0;
        const seen = new Set<string>();
        for (const g of bundle.groups) {
            const k = normKey(g.name);
            const exists = lookups.groupByName.has(k) || seen.has(k);
            seen.add(k);
            if (exists) {
                if (strat === 'update') toUpdate++;
                else toSkip++;
            } else {
                toCreate++;
            }
        }
        summaries.push({
            entity: 'groups',
            validCount: bundle.groups.length,
            toCreate,
            toUpdate,
            toSkip,
            sampleLabels: bundle.groups.slice(0, 5).map((g) => `${g.name}${g.departure_date ? ` (${g.departure_date})` : ''}`),
        });
    }

    // 2. Hotels
    if (bundle.hotels.length > 0) {
        let toCreate = 0;
        let toUpdate = 0;
        let toSkip = 0;
        const seen = new Set<string>();
        for (const h of bundle.hotels) {
            const k = `${normKey(h.name)}|${normKey(h.city)}`;
            const exists = lookups.hotelByKey.has(k) || seen.has(k);
            seen.add(k);
            if (exists) {
                if (strat === 'update') toUpdate++;
                else toSkip++;
            } else {
                toCreate++;
            }
        }
        summaries.push({
            entity: 'hotels',
            validCount: bundle.hotels.length,
            toCreate,
            toUpdate,
            toSkip,
            sampleLabels: bundle.hotels.slice(0, 5).map((h) => `${h.name} — ${h.city} (${h.stars}★)`),
        });
    }

    // 3. Flights
    if (bundle.flights.length > 0) {
        let toCreate = 0;
        let toUpdate = 0;
        let toSkip = 0;
        const seen = new Set<string>();
        for (const f of bundle.flights) {
            const sig = flightSignature(f.type, f.segments);
            const exists = lookups.flightBySig.has(sig) || seen.has(sig);
            seen.add(sig);
            if (exists) {
                if (strat === 'update') toUpdate++;
                else toSkip++;
            } else {
                toCreate++;
            }
        }
        summaries.push({
            entity: 'flights',
            validCount: bundle.flights.length,
            toCreate,
            toUpdate,
            toSkip,
            sampleLabels: bundle.flights.slice(0, 5).map((f) => {
                const s = f.segments[0];
                return `${f.type} · ${s.flight_number} (${s.departure_airport}→${s.arrival_airport})`;
            }),
        });
    }

    // 4. Pilgrims
    if (bundle.pilgrims.length > 0) {
        let toCreate = 0;
        let toUpdate = 0;
        let toSkip = 0;
        const seen = new Set<string>();
        for (const p of bundle.pilgrims) {
            const emailKey = p.email ? normKey(p.email) : '';
            const exists = Boolean(emailKey && (lookups.pilgrimByEmail.has(emailKey) || seen.has(emailKey)));
            if (emailKey) seen.add(emailKey);
            if (exists) {
                if (strat === 'update') toUpdate++;
                else toSkip++;
            } else {
                toCreate++;
            }
        }
        summaries.push({
            entity: 'pilgrims',
            validCount: bundle.pilgrims.length,
            toCreate,
            toUpdate,
            toSkip,
            sampleLabels: bundle.pilgrims.slice(0, 5).map((p) => `${p.first_name} ${p.family_name}${p.group_name ? ` — ${p.group_name}` : ''}`),
        });
    }

    // 5. Hajj Requests
    if (bundle.hajj_requests.length > 0) {
        let toCreate = 0;
        let toUpdate = 0;
        let toSkip = 0;
        const seen = new Set<string>();
        for (const hr of bundle.hajj_requests) {
            const k = `${normKey(hr.email)}|${hr.hajj_year}`;
            const exists = lookups.hajjByKey.has(k) || seen.has(k);
            seen.add(k);
            if (exists) {
                if (strat === 'update') toUpdate++;
                else toSkip++;
            } else {
                toCreate++;
            }
        }
        summaries.push({
            entity: 'hajj_requests',
            validCount: bundle.hajj_requests.length,
            toCreate,
            toUpdate,
            toSkip,
            sampleLabels: bundle.hajj_requests.slice(0, 5).map((hr) => `${hr.first_name} ${hr.family_name} (Hajj ${hr.hajj_year})`),
        });
    }

    const totalToWrite = summaries.reduce((acc, s) => acc + s.toCreate + s.toUpdate, 0);

    return {
        success: true,
        summaries,
        errors: bundle.errors,
        totalToWrite,
    };
}

/**
 * Étape 2 (Exécution) : importe les données validées dans l'ordre référentiel
 * (groups -> hotels -> flights -> pilgrims -> hajj_requests) avec consentement RGPD explicite.
 */
export async function executeDatabaseImportAction(params: {
    content: string;
    format: 'csv' | 'json';
    targetEntity?: ImportEntityType;
    duplicateStrategy: DuplicateStrategy;
    gdprConfirmed: boolean;
}): Promise<ImportExecutionResult> {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
        return { success: false, error: 'Non autorisé. Accès réservé aux administrateurs.' };
    }

    if (!params.gdprConfirmed) {
        return {
            success: false,
            error: "Confirmation RGPD requise : veuillez confirmer la base légale des données avant l'import.",
        };
    }

    const bundle = parseAndValidateImportContent({
        content: params.content,
        format: params.format,
        targetEntity: params.targetEntity,
    });

    const supabase = createAdminClient();
    const agencyId = await resolveAgencyId(supabase);
    const lookups = await fetchExistingLookups(supabase);
    const strat = params.duplicateStrategy;

    const runtimeErrors = [...bundle.errors];
    const summaries: EntityExecutionSummary[] = [];

    // 1. GROUPS
    if (bundle.groups.length > 0) {
        const stat: EntityExecutionSummary = { entity: 'groups', created: 0, updated: 0, skipped: 0, failed: 0 };
        for (let i = 0; i < bundle.groups.length; i++) {
            const g = bundle.groups[i];
            const key = normKey(g.name);
            const existingId = lookups.groupByName.get(key);
            if (existingId) {
                if (strat === 'skip') {
                    stat.skipped++;
                    continue;
                }
                const { error } = await supabase
                    .from('groups')
                    .update({
                        departure_date: g.departure_date ?? null,
                        status: g.status,
                        price: g.price ?? null,
                        flight_type: g.flight_type,
                        formula_type: g.formula_type,
                        is_featured: g.is_featured,
                    })
                    .eq('id', existingId);
                if (error) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'groups', rowIndex: i + 1, message: 'Échec de mise à jour du groupe.' });
                } else {
                    stat.updated++;
                }
            } else {
                const { data: inserted, error } = await supabase
                    .from('groups')
                    .insert({
                        agency_id: agencyId,
                        name: g.name,
                        departure_date: g.departure_date ?? null,
                        status: g.status,
                        price: g.price ?? null,
                        flight_type: g.flight_type,
                        formula_type: g.formula_type,
                        is_featured: g.is_featured,
                    })
                    .select('id')
                    .single();
                if (error || !inserted) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'groups', rowIndex: i + 1, message: 'Échec de création du groupe.' });
                } else {
                    lookups.groupByName.set(key, inserted.id);
                    stat.created++;
                }
            }
        }
        summaries.push(stat);
    }

    // 2. HOTELS (+ ROOMS)
    if (bundle.hotels.length > 0) {
        const stat: EntityExecutionSummary = { entity: 'hotels', created: 0, updated: 0, skipped: 0, failed: 0 };
        for (let i = 0; i < bundle.hotels.length; i++) {
            const h = bundle.hotels[i];
            const key = `${normKey(h.name)}|${normKey(h.city)}`;
            const existingId = lookups.hotelByKey.get(key);
            if (existingId) {
                if (strat === 'skip') {
                    stat.skipped++;
                    continue;
                }
                const { error } = await supabase
                    .from('hotels')
                    .update({
                        stars: h.stars,
                        address: h.address ?? null,
                        distance_from_haram: h.distance_from_haram ?? null,
                    })
                    .eq('id', existingId);
                if (error) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'hotels', rowIndex: i + 1, message: "Échec de mise à jour de l'hôtel." });
                } else {
                    stat.updated++;
                }
            } else {
                const { data: inserted, error } = await supabase
                    .from('hotels')
                    .insert({
                        agency_id: agencyId,
                        name: h.name,
                        city: h.city,
                        stars: h.stars,
                        address: h.address ?? null,
                        distance_from_haram: h.distance_from_haram ?? null,
                    })
                    .select('id')
                    .single();
                if (error || !inserted) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'hotels', rowIndex: i + 1, message: "Échec de création de l'hôtel." });
                } else {
                    lookups.hotelByKey.set(key, inserted.id);
                    if (h.rooms && h.rooms.length > 0) {
                        const roomRows = h.rooms.map((rm) => ({
                            hotel_id: inserted.id,
                            room_number: rm.room_number || null,
                            type: rm.type,
                            capacity: rm.capacity,
                            has_breakfast: rm.has_breakfast,
                        }));
                        await supabase.from('rooms').insert(roomRows);
                    }
                    stat.created++;
                }
            }
        }
        summaries.push(stat);
    }

    // 3. FLIGHTS (+ FLIGHT_SEGMENTS)
    if (bundle.flights.length > 0) {
        const stat: EntityExecutionSummary = { entity: 'flights', created: 0, updated: 0, skipped: 0, failed: 0 };
        for (let i = 0; i < bundle.flights.length; i++) {
            const f = bundle.flights[i];
            const sig = flightSignature(f.type, f.segments);
            const existingId = lookups.flightBySig.get(sig);
            if (existingId) {
                if (strat === 'skip') {
                    stat.skipped++;
                    continue;
                }
                await supabase.from('flight_segments').delete().eq('flight_id', existingId);
                const segRows = f.segments.map((s, idx) => ({
                    flight_id: existingId,
                    flight_number: s.flight_number,
                    airline: s.airline,
                    departure_airport: s.departure_airport,
                    arrival_airport: s.arrival_airport,
                    departure_time: s.departure_time,
                    arrival_time: s.arrival_time,
                    sequence_order: s.sequence_order ?? idx,
                }));
                const { error } = await supabase.from('flight_segments').insert(segRows);
                if (error) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'flights', rowIndex: i + 1, message: 'Échec de mise à jour des segments du vol.' });
                } else {
                    stat.updated++;
                }
            } else {
                const { data: insertedFlight, error: fErr } = await supabase
                    .from('flights')
                    .insert({
                        agency_id: agencyId,
                        type: f.type,
                    })
                    .select('id')
                    .single();
                if (fErr || !insertedFlight) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'flights', rowIndex: i + 1, message: 'Échec de création du vol.' });
                    continue;
                }
                const segRows = f.segments.map((s, idx) => ({
                    flight_id: insertedFlight.id,
                    flight_number: s.flight_number,
                    airline: s.airline,
                    departure_airport: s.departure_airport,
                    arrival_airport: s.arrival_airport,
                    departure_time: s.departure_time,
                    arrival_time: s.arrival_time,
                    sequence_order: s.sequence_order ?? idx,
                }));
                const { error: sErr } = await supabase.from('flight_segments').insert(segRows);
                if (sErr) {
                    await supabase.from('flights').delete().eq('id', insertedFlight.id);
                    stat.failed++;
                    runtimeErrors.push({ entity: 'flights', rowIndex: i + 1, message: 'Échec de création des segments du vol.' });
                } else {
                    lookups.flightBySig.set(sig, insertedFlight.id);
                    stat.created++;
                }
            }
        }
        summaries.push(stat);
    }

    // 4. PILGRIMS (profiles + pilgrims — sans spammer auth.users; l'OTP provisionne auth à la 1re connexion)
    if (bundle.pilgrims.length > 0) {
        const stat: EntityExecutionSummary = { entity: 'pilgrims', created: 0, updated: 0, skipped: 0, failed: 0 };
        for (let i = 0; i < bundle.pilgrims.length; i++) {
            const p = bundle.pilgrims[i];
            const emailKey = p.email ? normKey(p.email) : '';
            const existingId = emailKey ? lookups.pilgrimByEmail.get(emailKey) : undefined;
            const resolvedGroupId =
                p.group_id || (p.group_name ? lookups.groupByName.get(normKey(p.group_name)) || null : null);

            if (existingId) {
                if (strat === 'skip') {
                    stat.skipped++;
                    continue;
                }
                const { error: profErr } = await supabase
                    .from('profiles')
                    .update({
                        full_name: `${p.first_name} ${p.family_name}`.trim(),
                        first_name: p.first_name,
                        family_name: p.family_name,
                        gender: p.gender,
                        phone: p.phone ?? null,
                        address: p.address ?? null,
                        postal_code: p.postal_code ?? null,
                        city: p.city ?? null,
                        invoice_number: p.invoice_number ?? null,
                        visa_status: p.visa_status,
                        checkin_done: p.checkin_done,
                    })
                    .eq('id', existingId);
                const { error: pilgErr } = await supabase
                    .from('pilgrims')
                    .upsert({
                        id: existingId,
                        group_id: resolvedGroupId,
                        requested_room_type: p.requested_room_type,
                        has_breakfast: p.has_breakfast,
                        package_price: p.package_price ?? null,
                    });
                if (profErr || pilgErr) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'pilgrims', rowIndex: i + 1, message: 'Échec de mise à jour du pèlerin.' });
                } else {
                    stat.updated++;
                }
            } else {
                const newId = crypto.randomUUID();
                const { error: profErr } = await supabase.from('profiles').insert({
                    id: newId,
                    email: emailKey || null,
                    full_name: `${p.first_name} ${p.family_name}`.trim(),
                    first_name: p.first_name,
                    family_name: p.family_name,
                    gender: p.gender,
                    phone: p.phone ?? null,
                    address: p.address ?? null,
                    postal_code: p.postal_code ?? null,
                    city: p.city ?? null,
                    invoice_number: p.invoice_number ?? null,
                    role: 'PILGRIM',
                    visa_status: p.visa_status,
                    checkin_done: p.checkin_done,
                });
                if (profErr) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'pilgrims', rowIndex: i + 1, message: 'Échec de création du profil pèlerin.' });
                    continue;
                }
                const { error: pilgErr } = await supabase.from('pilgrims').insert({
                    id: newId,
                    group_id: resolvedGroupId,
                    requested_room_type: p.requested_room_type,
                    has_breakfast: p.has_breakfast,
                    package_price: p.package_price ?? null,
                });
                if (pilgErr) {
                    await supabase.from('profiles').delete().eq('id', newId);
                    stat.failed++;
                    runtimeErrors.push({ entity: 'pilgrims', rowIndex: i + 1, message: 'Échec de création du dossier pèlerin.' });
                } else {
                    if (emailKey) lookups.pilgrimByEmail.set(emailKey, newId);
                    stat.created++;
                }
            }
        }
        summaries.push(stat);
    }

    // 5. HAJJ REQUESTS
    if (bundle.hajj_requests.length > 0) {
        const stat: EntityExecutionSummary = { entity: 'hajj_requests', created: 0, updated: 0, skipped: 0, failed: 0 };
        for (let i = 0; i < bundle.hajj_requests.length; i++) {
            const hr = bundle.hajj_requests[i];
            const key = `${normKey(hr.email)}|${hr.hajj_year}`;
            const existingId = lookups.hajjByKey.get(key);
            if (existingId) {
                if (strat === 'skip') {
                    stat.skipped++;
                    continue;
                }
                const { error } = await supabase
                    .from('hajj_requests')
                    .update({
                        first_name: hr.first_name,
                        family_name: hr.family_name,
                        nationality: hr.nationality,
                        phone: hr.phone,
                        address: hr.address,
                        people_count: hr.people_count,
                        has_nusuk_account: hr.has_nusuk_account,
                        nusuk_account_year: hr.nusuk_account_year,
                        nusuk_account_status: hr.nusuk_account_status,
                        availability_slots: hr.availability_slots ?? null,
                        admin_notes: hr.admin_notes ?? null,
                        status: hr.status,
                    })
                    .eq('id', existingId);
                if (error) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'hajj_requests', rowIndex: i + 1, message: 'Échec de mise à jour de la demande Hajj.' });
                } else {
                    stat.updated++;
                }
            } else {
                const { data: inserted, error } = await supabase
                    .from('hajj_requests')
                    .insert({
                        first_name: hr.first_name,
                        family_name: hr.family_name,
                        nationality: hr.nationality,
                        phone: hr.phone,
                        email: normKey(hr.email),
                        address: hr.address,
                        people_count: hr.people_count,
                        hajj_year: hr.hajj_year,
                        has_nusuk_account: hr.has_nusuk_account,
                        nusuk_account_year: hr.nusuk_account_year,
                        nusuk_account_status: hr.nusuk_account_status,
                        availability_slots: hr.availability_slots ?? null,
                        admin_notes: hr.admin_notes ?? null,
                        status: hr.status,
                    })
                    .select('id')
                    .single();
                if (error || !inserted) {
                    stat.failed++;
                    runtimeErrors.push({ entity: 'hajj_requests', rowIndex: i + 1, message: 'Échec de création de la demande Hajj.' });
                } else {
                    lookups.hajjByKey.set(key, inserted.id);
                    stat.created++;
                }
            }
        }
        summaries.push(stat);
    }

    revalidatePath('/');
    revalidatePath('/backoffice');
    revalidatePath('/backoffice/concierge');
    revalidatePath('/backoffice/groups');
    revalidatePath('/backoffice/logistics/flights');
    revalidatePath('/backoffice/logistics/hotels');
    revalidatePath('/backoffice/hajj');

    return {
        success: true,
        summaries,
        errors: runtimeErrors,
    };
}

/**
 * Exporte l'ensemble des 5 tables métier en JSON multi-tables réimportable sans perte.
 */
export async function exportFullDatabaseJsonAction(): Promise<{
    success: boolean;
    error?: string;
    data?: Record<string, unknown>;
}> {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
        return { success: false, error: 'Non autorisé. Accès réservé aux administrateurs.' };
    }

    try {
        const supabase = createAdminClient();
        const [groupsRes, hotelsRes, flightsRes, pilgrimsRes, hajjRes] = await Promise.all([
            supabase
                .from('groups')
                .select('id, name, departure_date, status, price, flight_type, formula_type, is_featured')
                .order('departure_date', { ascending: true }),
            supabase
                .from('hotels')
                .select('id, name, city, stars, address, distance_from_haram, rooms(room_number, type, capacity, has_breakfast)')
                .order('name', { ascending: true }),
            supabase
                .from('flights')
                .select('id, type, flight_segments(flight_number, airline, departure_airport, arrival_airport, departure_time, arrival_time, sequence_order)')
                .order('created_at', { ascending: false }),
            supabase
                .from('profiles')
                .select(
                    'id, first_name, family_name, full_name, gender, email, phone, address, postal_code, city, invoice_number, visa_status, checkin_done, pilgrims!pilgrims_id_fkey(group_id, requested_room_type, has_breakfast, package_price, groups(name))'
                )
                .eq('role', 'PILGRIM'),
            supabase
                .from('hajj_requests')
                .select(
                    'first_name, family_name, nationality, phone, email, address, people_count, hajj_year, has_nusuk_account, nusuk_account_year, nusuk_account_status, availability_slots, admin_notes, status'
                )
                .order('created_at', { ascending: false }),
        ]);

        const pilgrims = (pilgrimsRes.data || []).map((p: any) => {
            const det = Array.isArray(p.pilgrims) ? p.pilgrims[0] : p.pilgrims;
            const parts = (p.full_name || '').trim().split(/\s+/);
            return {
                first_name: p.first_name || parts[0] || '',
                family_name: p.family_name || parts.slice(1).join(' ') || '',
                gender: p.gender || 'M',
                email: p.email || null,
                phone: p.phone || null,
                address: p.address || null,
                postal_code: p.postal_code || null,
                city: p.city || null,
                group_id: det?.group_id || null,
                group_name: det?.groups?.name || null,
                requested_room_type: det?.requested_room_type || 'DOUBLE',
                has_breakfast: Boolean(det?.has_breakfast),
                package_price: det?.package_price !== null && det?.package_price !== undefined ? Number(det.package_price) : null,
                invoice_number: p.invoice_number || null,
                visa_status: p.visa_status || 'PENDING',
                checkin_done: Boolean(p.checkin_done),
            };
        });

        const flights = (flightsRes.data || []).map((f: any) => ({
            type: f.type,
            segments: Array.isArray(f.flight_segments)
                ? [...f.flight_segments].sort((a: any, b: any) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0))
                : [],
        }));

        return {
            success: true,
            data: {
                schema_version: '1.0',
                exported_at: new Date().toISOString(),
                groups: groupsRes.data || [],
                hotels: hotelsRes.data || [],
                flights,
                pilgrims,
                hajj_requests: hajjRes.data || [],
            },
        };
    } catch {
        console.error('exportFullDatabaseJsonAction failed');
        return { success: false, error: "Erreur lors de l'export complet de la base de données." };
    }
}
