import { z } from 'zod';

export type ImportEntityType = 'groups' | 'hotels' | 'flights' | 'pilgrims' | 'hajj_requests';
export type DuplicateStrategy = 'skip' | 'update';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 Mo
export const MAX_ROWS_PER_ENTITY = 1000;

export const IMPORT_ENTITY_LABELS: Record<ImportEntityType, string> = {
    groups: 'Groupes',
    hotels: 'Hôtels',
    flights: 'Vols',
    pilgrims: 'Pèlerins',
    hajj_requests: 'Demandes Hajj',
};

/**
 * Neutralise les payloads d'injection de formules CSV (Excel/LibreOffice)
 * tout en préservant les numéros de téléphone internationaux (+33...) et nombres négatifs simples.
 */
export function sanitizeImportString(value: unknown): string {
    if (value === null || value === undefined) return '';
    let str = String(value).trim();
    if (!str) return '';

    // Supprimer les caractères de contrôle dangereux (hors retours ligne normaux)
    str = str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    // Injection formule : commence par =, @, ou +/- suivi d'une lettre/parenthèse/pipe (ex: +CMD|, +SUM(...))
    if (/^[=@]/.test(str) || /^[+-]\s*[A-Za-z(|!]/.test(str)) {
        str = str.replace(/^[=@+-]+/, '').trim();
    }
    return str;
}

/**
 * Détecte automatiquement le séparateur CSV (, ou ;) sur la ligne d'en-tête
 */
export function detectCsvDelimiter(csvText: string): ',' | ';' {
    const clean = csvText.replace(/^\uFEFF/, '');
    const firstLine = clean.split(/\r?\n/)[0] || '';
    let inQuotes = false;
    let commas = 0;
    let semis = 0;
    for (let i = 0; i < firstLine.length; i++) {
        const ch = firstLine[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (!inQuotes) {
            if (ch === ',') commas++;
            else if (ch === ';') semis++;
        }
    }
    return semis > commas ? ';' : ',';
}

/**
 * Parseur CSV RFC-4180 (gère guillemets échappés, retours ligne dans cellules, UTF-8 BOM et séparateurs , / ;)
 */
export function parseCsvText(csvText: string): Record<string, string>[] {
    const clean = csvText.replace(/^\uFEFF/, '').trim();
    if (!clean) return [];

    const delimiter = detectCsvDelimiter(clean);
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        const next = clean[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                currentField += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                currentField += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === delimiter) {
                currentRow.push(currentField);
                currentField = '';
            } else if (ch === '\r' && next === '\n') {
                currentRow.push(currentField);
                rows.push(currentRow);
                currentRow = [];
                currentField = '';
                i++;
            } else if (ch === '\n' || ch === '\r') {
                currentRow.push(currentField);
                rows.push(currentRow);
                currentRow = [];
                currentField = '';
            } else {
                currentField += ch;
            }
        }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
        currentRow.push(currentField);
        rows.push(currentRow);
    }

    if (rows.length < 2) return [];

    const headers = rows[0].map((h) => h.trim());
    const result: Record<string, string>[] = [];

    for (let r = 1; r < rows.length; r++) {
        const values = rows[r];
        if (values.every((v) => !v || !v.trim())) continue;
        const obj: Record<string, string> = {};
        for (let c = 0; c < headers.length; c++) {
            const key = headers[c];
            if (!key) continue;
            obj[key] = sanitizeImportString(values[c] ?? '');
        }
        result.push(obj);
    }

    return result;
}

function normalizeHeaderKey(key: string): string {
    return key
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
}

function buildNormalizedRow(raw: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw || {})) {
        out[normalizeHeaderKey(k)] = typeof v === 'string' ? sanitizeImportString(v) : v;
    }
    return out;
}

function pickStr(row: Record<string, unknown>, keys: string[], fallback = ''): string {
    for (const k of keys) {
        const v = row[k];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
            return sanitizeImportString(v);
        }
    }
    return fallback;
}

function pickNum(row: Record<string, unknown>, keys: string[]): number | undefined {
    for (const k of keys) {
        const v = row[k];
        if (v === undefined || v === null || v === '') continue;
        const cleaned = String(v).replace(/\s+/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
        const n = Number(cleaned);
        if (!Number.isNaN(n) && Number.isFinite(n)) return n;
    }
    return undefined;
}

function pickBool(row: Record<string, unknown>, keys: string[], fallback = false): boolean {
    for (const k of keys) {
        const v = row[k];
        if (v === undefined || v === null || v === '') continue;
        if (typeof v === 'boolean') return v;
        const s = String(v).trim().toLowerCase();
        if (['true', '1', 'oui', 'yes', 'vrai', 'o'].includes(s)) return true;
        if (['false', '0', 'non', 'no', 'faux', 'n'].includes(s)) return false;
    }
    return fallback;
}

function normalizeDateStr(val: string): string | null {
    if (!val) return null;
    const trimmed = val.trim();
    // YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    // DD/MM/YYYY
    const fr = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (fr) return `${fr[3]}-${fr[2]}-${fr[1]}`;
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return null;
}

function normalizeIsoDateTime(val: string): string | null {
    if (!val) return null;
    const trimmed = val.trim();
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
    // DD/MM/YYYY HH:MM
    const fr = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})[\sT]+(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (fr) {
        const iso = `${fr[3]}-${fr[2]}-${fr[1]}T${fr[4]}:${fr[5]}:${fr[6] || '00'}Z`;
        const df = new Date(iso);
        if (!Number.isNaN(df.getTime())) return df.toISOString();
    }
    return null;
}

// ---------------------------------------------------------------------------
// Schémas Zod normalisés par entité
// ---------------------------------------------------------------------------

export const ImportGroupSchema = z.object({
    name: z.string().min(2, 'Nom de groupe requis (2 caractères min.)').max(150),
    departure_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date de départ invalide (YYYY-MM-DD)').nullable().optional(),
    status: z.string().max(40).default('En préparation'),
    price: z.number().nonnegative().nullable().optional(),
    flight_type: z.enum(['DIRECT', 'LAYOVER']).default('DIRECT'),
    formula_type: z.string().max(40).default('CLASSIQUE'),
    is_featured: z.boolean().default(false),
});

export const ImportHotelRoomSchema = z.object({
    room_number: z.string().max(30).optional(),
    type: z.enum(['SINGLE', 'DOUBLE', 'TRIPLE', 'QUADRUPLE', 'QUINTUPLE', 'SUITE']).default('DOUBLE'),
    capacity: z.number().int().min(1).max(10).default(2),
    has_breakfast: z.boolean().default(false),
});

export const ImportHotelSchema = z.object({
    name: z.string().min(2, "Nom d'hôtel requis").max(150),
    city: z.enum(['MAKKAH', 'MADINAH', 'JEDDAH']),
    stars: z.number().int().min(1).max(5).default(4),
    address: z.string().max(250).nullable().optional(),
    distance_from_haram: z.number().int().nonnegative().nullable().optional(),
    rooms: z.array(ImportHotelRoomSchema).optional(),
});

export const ImportFlightSegmentSchema = z.object({
    flight_number: z.string().min(2, 'Numéro de vol requis').max(20),
    airline: z.string().min(2, 'Compagnie requise').max(100),
    departure_airport: z.string().length(3, 'Code IATA départ (3 lettres)').transform((s) => s.toUpperCase()),
    arrival_airport: z.string().length(3, 'Code IATA arrivée (3 lettres)').transform((s) => s.toUpperCase()),
    departure_time: z.string().min(10, 'Date/heure départ requise'),
    arrival_time: z.string().min(10, 'Date/heure arrivée requise'),
    sequence_order: z.number().int().nonnegative().default(0),
});

export const ImportFlightSchema = z.object({
    type: z.enum(['ALLER', 'RETOUR']).default('ALLER'),
    segments: z.array(ImportFlightSegmentSchema).min(1, 'Au moins un segment de vol requis'),
});

export const ImportPilgrimSchema = z.object({
    first_name: z.string().min(1, 'Prénom requis').max(100),
    family_name: z.string().min(1, 'Nom de famille requis').max(100),
    gender: z.enum(['M', 'F']).default('M'),
    email: z.string().email('Adresse e-mail invalide').optional().nullable(),
    phone: z.string().max(40).optional().nullable(),
    address: z.string().max(250).optional().nullable(),
    postal_code: z.string().max(20).optional().nullable(),
    city: z.string().max(100).optional().nullable(),
    group_id: z.string().uuid().optional().nullable(),
    group_name: z.string().max(150).optional().nullable(),
    requested_room_type: z.enum(['SINGLE', 'DOUBLE', 'TRIPLE', 'QUADRUPLE', 'QUINTUPLE']).default('DOUBLE'),
    has_breakfast: z.boolean().default(false),
    package_price: z.number().nonnegative().nullable().optional(),
    invoice_number: z.string().max(80).optional().nullable(),
    visa_status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
    checkin_done: z.boolean().default(false),
});

export const ImportHajjRequestSchema = z.object({
    first_name: z.string().min(1, 'Prénom requis').max(100),
    family_name: z.string().min(1, 'Nom de famille requis').max(100),
    nationality: z.string().min(1).max(80).default('Française'),
    phone: z.string().min(4, 'Téléphone requis').max(40),
    email: z.string().email('E-mail invalide'),
    address: z.string().max(250).default('Non renseignée'),
    people_count: z.number().int().min(1).max(30).default(1),
    hajj_year: z.number().int().min(2025).max(2035).default(2027),
    has_nusuk_account: z.string().max(30).default('NON'),
    nusuk_account_year: z.string().max(30).default('NON_APPLICABLE'),
    nusuk_account_status: z.string().max(40).default('NON_VERIFIE'),
    availability_slots: z.string().max(250).optional().nullable(),
    admin_notes: z.string().max(1000).optional().nullable(),
    status: z.string().max(30).default('PENDING'),
});

export type ImportGroupInput = z.infer<typeof ImportGroupSchema>;
export type ImportHotelInput = z.infer<typeof ImportHotelSchema>;
export type ImportFlightInput = z.infer<typeof ImportFlightSchema>;
export type ImportPilgrimInput = z.infer<typeof ImportPilgrimSchema>;
export type ImportHajjRequestInput = z.infer<typeof ImportHajjRequestSchema>;

export interface ParsedImportBundle {
    groups: ImportGroupInput[];
    hotels: ImportHotelInput[];
    flights: ImportFlightInput[];
    pilgrims: ImportPilgrimInput[];
    hajj_requests: ImportHajjRequestInput[];
    errors: { entity: ImportEntityType; rowIndex: number; message: string }[];
}

// ---------------------------------------------------------------------------
// Normalisateurs par entité (tolérants CSV FR/EN et JSON)
// ---------------------------------------------------------------------------

function normalizeGroupRow(raw: Record<string, unknown>): Record<string, unknown> {
    const r = buildNormalizedRow(raw);
    const ft = pickStr(r, ['flight_type', 'type_vol', 'type_de_vol'], 'DIRECT').toUpperCase();
    const depRaw = pickStr(r, ['departure_date', 'date_depart', 'date_de_depart', 'date']);
    return {
        name: pickStr(r, ['name', 'nom', 'nom_groupe', 'groupe']),
        departure_date: depRaw ? normalizeDateStr(depRaw) : null,
        status: pickStr(r, ['status', 'statut'], 'En préparation'),
        price: pickNum(r, ['price', 'prix', 'tarif']) ?? null,
        flight_type: ft.includes('ESCALE') || ft === 'LAYOVER' ? 'LAYOVER' : 'DIRECT',
        formula_type: pickStr(r, ['formula_type', 'formule', 'type_formule'], 'CLASSIQUE').toUpperCase(),
        is_featured: pickBool(r, ['is_featured', 'mis_en_avant', 'vedette'], false),
    };
}

function normalizeCity(raw: string): 'MAKKAH' | 'MADINAH' | 'JEDDAH' | string {
    const c = raw
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    if (c.includes('MAKK') || c.includes('MECC') || c.includes('MECQU')) return 'MAKKAH';
    if (c.includes('MADIN') || c.includes('MEDIN')) return 'MADINAH';
    if (c.includes('JEDD') || c.includes('DJEDD')) return 'JEDDAH';
    return c;
}

function normalizeHotelRow(raw: Record<string, unknown>): Record<string, unknown> {
    const r = buildNormalizedRow(raw);
    const rooms: any[] = [];
    if (Array.isArray(raw.rooms)) {
        for (const rm of raw.rooms as any[]) {
            const type = String(rm?.type || 'DOUBLE').toUpperCase();
            rooms.push({
                room_number: rm?.room_number ? sanitizeImportString(rm.room_number) : undefined,
                type,
                capacity: Number(rm?.capacity) || (type === 'SINGLE' ? 1 : type === 'TRIPLE' ? 3 : type === 'QUADRUPLE' ? 4 : type === 'QUINTUPLE' ? 5 : 2),
                has_breakfast: Boolean(rm?.has_breakfast),
            });
        }
    } else {
        const addQty = (type: string, capacity: number, qty?: number) => {
            const safeQty = Math.min(Math.max(0, Math.floor(qty || 0)), 100);
            for (let i = 0; i < safeQty; i++) {
                rooms.push({ type, capacity, has_breakfast: false });
            }
        };
        addQty('DOUBLE', 2, pickNum(r, ['double_qty', 'chambres_doubles', 'nb_double']));
        addQty('TRIPLE', 3, pickNum(r, ['triple_qty', 'chambres_triples', 'nb_triple']));
        addQty('QUADRUPLE', 4, pickNum(r, ['quadruple_qty', 'chambres_quadruples', 'nb_quadruple']));
    }

    return {
        name: pickStr(r, ['name', 'nom', 'hotel', 'nom_hotel']),
        city: normalizeCity(pickStr(r, ['city', 'ville'], 'MAKKAH')),
        stars: Math.min(5, Math.max(1, Math.round(pickNum(r, ['stars', 'etoiles']) ?? 4))),
        address: pickStr(r, ['address', 'adresse']) || null,
        distance_from_haram: pickNum(r, ['distance_from_haram', 'distance', 'distance_haram']) ?? null,
        rooms: rooms.length > 0 ? rooms : undefined,
    };
}

function normalizeFlightRow(raw: Record<string, unknown>): Record<string, unknown> {
    const r = buildNormalizedRow(raw);
    const rawType = pickStr(r, ['type', 'direction', 'sens'], 'ALLER').toUpperCase();
    const type = rawType.includes('RET') ? 'RETOUR' : 'ALLER';

    const rawSegments = Array.isArray(raw.segments)
        ? raw.segments
        : Array.isArray(raw.flight_segments)
          ? raw.flight_segments
          : [raw];

    const segments = (rawSegments as Record<string, unknown>[]).map((s, idx) => {
        const sr = buildNormalizedRow(s);
        const depTime = normalizeIsoDateTime(pickStr(sr, ['departure_time', 'heure_depart', 'depart', 'date_depart']));
        const arrTime = normalizeIsoDateTime(pickStr(sr, ['arrival_time', 'heure_arrivee', 'arrivee', 'date_arrivee']));
        return {
            flight_number: pickStr(sr, ['flight_number', 'numero_vol', 'vol', 'num_vol']).toUpperCase(),
            airline: pickStr(sr, ['airline', 'compagnie']),
            departure_airport: pickStr(sr, ['departure_airport', 'aeroport_depart', 'de', 'from']).toUpperCase(),
            arrival_airport: pickStr(sr, ['arrival_airport', 'aeroport_arrivee', 'a', 'to']).toUpperCase(),
            departure_time: depTime || '',
            arrival_time: arrTime || '',
            sequence_order: pickNum(sr, ['sequence_order', 'ordre']) ?? idx,
        };
    });

    return { type, segments };
}

function normalizePilgrimRow(raw: Record<string, unknown>): Record<string, unknown> {
    const r = buildNormalizedRow(raw);
    let firstName = pickStr(r, ['first_name', 'prenom']);
    let familyName = pickStr(r, ['family_name', 'nom_de_famille', 'nom']);
    const fullName = pickStr(r, ['full_name', 'nom_complet']);

    if ((!firstName || !familyName) && fullName) {
        const parts = fullName.split(/\s+/).filter(Boolean);
        if (!firstName) firstName = parts[0] || '';
        if (!familyName) familyName = parts.slice(1).join(' ') || parts[0] || '';
    }

    const rawGender = pickStr(r, ['gender', 'genre', 'sexe'], 'M').toUpperCase();
    const gender: 'M' | 'F' = rawGender.startsWith('F') ? 'F' : 'M';

    const rawEmail = pickStr(r, ['email', 'e_mail', 'mail', 'adresse_email']).toLowerCase();
    const email = rawEmail && rawEmail !== 'non renseigné' && rawEmail !== 'non renseigne' ? rawEmail : null;

    const rawRoom = pickStr(r, ['requested_room_type', 'type_chambre', 'chambre'], 'DOUBLE').toUpperCase();
    const allowedRooms = ['SINGLE', 'DOUBLE', 'TRIPLE', 'QUADRUPLE', 'QUINTUPLE'];
    const requestedRoomType = allowedRooms.includes(rawRoom) ? rawRoom : 'DOUBLE';

    const rawVisa = pickStr(r, ['visa_status', 'statut_visa', 'visa'], 'PENDING').toUpperCase();
    const visaStatus = rawVisa === 'APPROVED' || rawVisa === 'VALIDE' || rawVisa === 'APPROUVE'
        ? 'APPROVED'
        : rawVisa === 'REJECTED' || rawVisa === 'REFUSE' || rawVisa === 'REJETE'
          ? 'REJECTED'
          : 'PENDING';

    const rawGroupId = pickStr(r, ['group_id']);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawGroupId);
    const rawGroupName = pickStr(r, ['group_name', 'groupe', 'nom_groupe']);
    const groupName = rawGroupName && rawGroupName.toLowerCase() !== 'sans groupe' ? rawGroupName : null;

    return {
        first_name: firstName,
        family_name: familyName,
        gender,
        email,
        phone: pickStr(r, ['phone', 'telephone', 'tel', 'whatsapp']) || null,
        address: pickStr(r, ['address', 'adresse']) || null,
        postal_code: pickStr(r, ['postal_code', 'code_postal', 'cp']) || null,
        city: pickStr(r, ['city', 'ville']) || null,
        group_id: isUuid ? rawGroupId : null,
        group_name: groupName,
        requested_room_type: requestedRoomType,
        has_breakfast: pickBool(r, ['has_breakfast', 'petit_dejeuner'], false),
        package_price: pickNum(r, ['package_price', 'prix_forfait', 'prix']) ?? null,
        invoice_number: pickStr(r, ['invoice_number', 'n_facture', 'facture', 'numero_facture']) || null,
        visa_status: visaStatus,
        checkin_done: pickBool(r, ['checkin_done', 'enregistrement_fait', 'checkin'], false),
    };
}

function normalizeHajjRow(raw: Record<string, unknown>): Record<string, unknown> {
    const r = buildNormalizedRow(raw);
    return {
        first_name: pickStr(r, ['first_name', 'prenom']),
        family_name: pickStr(r, ['family_name', 'nom_de_famille', 'nom']),
        nationality: pickStr(r, ['nationality', 'nationalite'], 'Française'),
        phone: pickStr(r, ['phone', 'telephone', 'tel']),
        email: pickStr(r, ['email', 'e_mail', 'mail']).toLowerCase(),
        address: pickStr(r, ['address', 'adresse'], 'Non renseignée'),
        people_count: Math.max(1, Math.round(pickNum(r, ['people_count', 'nombre_personnes', 'nb_personnes']) ?? 1)),
        hajj_year: Math.round(pickNum(r, ['hajj_year', 'annee_hajj', 'annee']) ?? 2027),
        has_nusuk_account: pickStr(r, ['has_nusuk_account', 'compte_nusuk'], 'NON'),
        nusuk_account_year: pickStr(r, ['nusuk_account_year', 'annee_compte_nusuk'], 'NON_APPLICABLE'),
        nusuk_account_status: pickStr(r, ['nusuk_account_status', 'statut_compte_nusuk'], 'NON_VERIFIE'),
        availability_slots: pickStr(r, ['availability_slots', 'creneaux', 'disponibilites']) || null,
        admin_notes: pickStr(r, ['admin_notes', 'notes', 'notes_admin']) || null,
        status: pickStr(r, ['status', 'statut'], 'PENDING').toUpperCase(),
    };
}

function validateEntityList<T>(
    entity: ImportEntityType,
    rawList: unknown[],
    normalizer: (r: Record<string, unknown>) => Record<string, unknown>,
    schema: z.ZodType<T, any, any>,
    errors: ParsedImportBundle['errors']
): T[] {
    const valid: T[] = [];
    if (rawList.length > MAX_ROWS_PER_ENTITY) {
        errors.push({
            entity,
            rowIndex: 0,
            message: `Limite dépassée : ${rawList.length} lignes reçues (maximum autorisé : ${MAX_ROWS_PER_ENTITY} lignes par table).`,
        });
        return valid;
    }

    rawList.forEach((item, idx) => {
        if (!item || typeof item !== 'object') {
            errors.push({ entity, rowIndex: idx + 1, message: 'Ligne vide ou format objet invalide.' });
            return;
        }
        const normalized = normalizer(item as Record<string, unknown>);
        const parsed = schema.safeParse(normalized);
        if (!parsed.success) {
            const firstIssue = (parsed.error as any).issues?.[0] || (parsed.error as any).errors?.[0];
            const pathStr = firstIssue?.path?.length ? `${firstIssue.path.join('.')}: ` : '';
            errors.push({
                entity,
                rowIndex: idx + 1,
                message: `${pathStr}${firstIssue?.message || 'Données invalides'}`,
            });
            return;
        }
        valid.push(parsed.data);
    });

    return valid;
}

/**
 * Point d'entrée principal : parse un contenu texte CSV ou JSON (multi-tables ou table unique)
 * et renvoie un bundle strictement validé par Zod + la liste détaillée des erreurs.
 */
export function parseAndValidateImportContent(params: {
    content: string;
    format: 'csv' | 'json';
    targetEntity?: ImportEntityType;
}): ParsedImportBundle {
    const { content, format, targetEntity } = params;
    const empty: ParsedImportBundle = {
        groups: [],
        hotels: [],
        flights: [],
        pilgrims: [],
        hajj_requests: [],
        errors: [],
    };

    const byteSize = new TextEncoder().encode(content || '').length;
    if (byteSize === 0) {
        empty.errors.push({ entity: targetEntity || 'pilgrims', rowIndex: 0, message: 'Le fichier importé est vide.' });
        return empty;
    }
    if (byteSize > MAX_IMPORT_BYTES) {
        empty.errors.push({
            entity: targetEntity || 'pilgrims',
            rowIndex: 0,
            message: `Fichier trop volumineux (${(byteSize / 1024 / 1024).toFixed(2)} Mo). Maximum autorisé : 5 Mo.`,
        });
        return empty;
    }

    const rawBuckets: Record<ImportEntityType, unknown[]> = {
        groups: [],
        hotels: [],
        flights: [],
        pilgrims: [],
        hajj_requests: [],
    };

    if (format === 'csv') {
        if (!targetEntity) {
            empty.errors.push({
                entity: 'pilgrims',
                rowIndex: 0,
                message: "Veuillez sélectionner la table cible pour un import CSV (Pèlerins, Groupes, Hôtels, Vols ou Demandes Hajj).",
            });
            return empty;
        }
        const rows = parseCsvText(content);
        if (rows.length === 0) {
            empty.errors.push({ entity: targetEntity, rowIndex: 0, message: 'Aucune ligne exploitable détectée dans le fichier CSV.' });
            return empty;
        }
        rawBuckets[targetEntity] = rows;
    } else {
        let parsedJson: unknown;
        try {
            parsedJson = JSON.parse(content.replace(/^\uFEFF/, ''));
        } catch {
            empty.errors.push({
                entity: targetEntity || 'pilgrims',
                rowIndex: 0,
                message: 'Fichier JSON invalide : impossible de décoder la structure JSON.',
            });
            return empty;
        }

        if (Array.isArray(parsedJson)) {
            const entity = targetEntity || 'pilgrims';
            rawBuckets[entity] = parsedJson;
        } else if (parsedJson && typeof parsedJson === 'object') {
            const obj = parsedJson as Record<string, unknown>;
            const dataRoot = (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
                ? (obj.data as Record<string, unknown>)
                : obj);

            let matchedAnyKey = false;
            const keyMap: [ImportEntityType, string[]][] = [
                ['groups', ['groups', 'groupes']],
                ['hotels', ['hotels', 'hôtels']],
                ['flights', ['flights', 'vols']],
                ['pilgrims', ['pilgrims', 'pelerins', 'pèlerins']],
                ['hajj_requests', ['hajj_requests', 'hajj', 'demandes_hajj']],
            ];

            for (const [entity, aliases] of keyMap) {
                for (const alias of aliases) {
                    if (Array.isArray(dataRoot[alias])) {
                        rawBuckets[entity] = dataRoot[alias] as unknown[];
                        matchedAnyKey = true;
                        break;
                    }
                }
            }

            if (!matchedAnyKey) {
                empty.errors.push({
                    entity: targetEntity || 'pilgrims',
                    rowIndex: 0,
                    message:
                        'Structure JSON non reconnue. Clés attendues : groups, hotels, flights, pilgrims ou hajj_requests (ou un tableau JSON simple).',
                });
                return empty;
            }
        } else {
            empty.errors.push({
                entity: targetEntity || 'pilgrims',
                rowIndex: 0,
                message: 'Le fichier JSON doit contenir un objet ou un tableau.',
            });
            return empty;
        }
    }

    empty.groups = validateEntityList('groups', rawBuckets.groups, normalizeGroupRow, ImportGroupSchema, empty.errors);
    empty.hotels = validateEntityList('hotels', rawBuckets.hotels, normalizeHotelRow, ImportHotelSchema, empty.errors);
    empty.flights = validateEntityList('flights', rawBuckets.flights, normalizeFlightRow, ImportFlightSchema, empty.errors);
    empty.pilgrims = validateEntityList('pilgrims', rawBuckets.pilgrims, normalizePilgrimRow, ImportPilgrimSchema, empty.errors);
    empty.hajj_requests = validateEntityList('hajj_requests', rawBuckets.hajj_requests, normalizeHajjRow, ImportHajjRequestSchema, empty.errors);

    return empty;
}

/**
 * Modèles CSV (Excel FR avec BOM UTF-8 et séparateur ;) téléchargeables en 1 clic
 */
export function generateCsvTemplate(entity: ImportEntityType): string {
    const BOM = '\uFEFF';
    switch (entity) {
        case 'pilgrims':
            return (
                BOM +
                'Prénom;Nom de Famille;Genre;Email;Téléphone;Adresse;Code Postal;Ville;Groupe;Type Chambre;Petit-Déjeuner;Prix Forfait;N° Facture;Statut Visa\n' +
                'Ahmed;Benali;Homme;ahmed.benali@example.com;+33612345678;12 Rue de la Paix;69190;Saint-Fons;Omra Ramadan Lyon;DOUBLE;Oui;1690;FAC-2026-001;PENDING\n'
            );
        case 'groups':
            return (
                BOM +
                'Nom;Date Départ;Statut;Prix;Type Vol;Formule;Mis en avant\n' +
                'Omra Ramadan Lyon;2027-02-20;En préparation;1690;DIRECT;PREMIUM;Oui\n'
            );
        case 'hotels':
            return (
                BOM +
                'Nom;Ville;Étoiles;Adresse;Distance Haram;Chambres Doubles;Chambres Triples;Chambres Quadruples\n' +
                'Pullman Zamzam Makkah;MAKKAH;5;Abraj Al Bait;100;5;3;4\n'
            );
        case 'flights':
            return (
                BOM +
                'Type;Numéro Vol;Compagnie;De;À;Départ;Arrivée\n' +
                'ALLER;SV142;Saudia;LYS;JED;2027-02-20T10:30:00Z;2027-02-20T18:15:00Z\n'
            );
        case 'hajj_requests':
            return (
                BOM +
                'Prénom;Nom de Famille;Nationalité;Téléphone;Email;Adresse;Nb Personnes;Année Hajj;Compte Nusuk;Statut\n' +
                'Karim;Mansouri;Française;+33698765432;karim.mansouri@example.com;20 Av Jean Jaurès Saint-Fons;2;2027;OUI;PENDING\n'
            );
    }
}

export function generateJsonBundleTemplate(): string {
    return JSON.stringify(
        {
            schema_version: '1.0',
            groups: [
                {
                    name: 'Omra Ramadan Lyon',
                    departure_date: '2027-02-20',
                    status: 'En préparation',
                    price: 1690,
                    flight_type: 'DIRECT',
                    formula_type: 'PREMIUM',
                    is_featured: true,
                },
            ],
            hotels: [
                {
                    name: 'Pullman Zamzam Makkah',
                    city: 'MAKKAH',
                    stars: 5,
                    address: 'Abraj Al Bait',
                    distance_from_haram: 100,
                    rooms: [
                        { type: 'DOUBLE', capacity: 2, has_breakfast: true },
                        { type: 'QUADRUPLE', capacity: 4, has_breakfast: true },
                    ],
                },
            ],
            flights: [
                {
                    type: 'ALLER',
                    segments: [
                        {
                            flight_number: 'SV142',
                            airline: 'Saudia',
                            departure_airport: 'LYS',
                            arrival_airport: 'JED',
                            departure_time: '2027-02-20T10:30:00Z',
                            arrival_time: '2027-02-20T18:15:00Z',
                            sequence_order: 0,
                        },
                    ],
                },
            ],
            pilgrims: [
                {
                    first_name: 'Ahmed',
                    family_name: 'Benali',
                    gender: 'M',
                    email: 'ahmed.benali@example.com',
                    phone: '+33612345678',
                    address: '12 Rue de la Paix',
                    postal_code: '69190',
                    city: 'Saint-Fons',
                    group_name: 'Omra Ramadan Lyon',
                    requested_room_type: 'DOUBLE',
                    has_breakfast: true,
                    package_price: 1690,
                    invoice_number: 'FAC-2026-001',
                    visa_status: 'PENDING',
                },
            ],
            hajj_requests: [
                {
                    first_name: 'Karim',
                    family_name: 'Mansouri',
                    nationality: 'Française',
                    phone: '+33698765432',
                    email: 'karim.mansouri@example.com',
                    address: '20 Av Jean Jaurès Saint-Fons',
                    people_count: 2,
                    hajj_year: 2027,
                    has_nusuk_account: 'OUI',
                    status: 'PENDING',
                },
            ],
        },
        null,
        2
    );
}
