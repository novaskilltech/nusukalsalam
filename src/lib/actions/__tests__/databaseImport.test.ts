import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    sanitizeImportString,
    parseCsvText,
    parseAndValidateImportContent,
    generateCsvTemplate,
    generateJsonBundleTemplate,
} from '@/lib/utils/databaseImport';

const isAdminMock = vi.fn(() => Promise.resolve(true));

const mockInsertResults: Record<string, any[]> = {};
const mockUpdateCalls: { table: string; payload: any }[] = [];

const createMockAdminClient = (existingData: {
    groups?: any[];
    hotels?: any[];
    flights?: any[];
    profiles?: any[];
    hajj_requests?: any[];
}) => ({
    from: vi.fn((table: string) => {
        const tableRows = (existingData as any)[table] || [];
        return {
            select: vi.fn(() => ({
                eq: vi.fn(() => ({
                    limit: vi.fn(() => ({
                        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                    })),
                    then: (resolve: any) => resolve({ data: tableRows, error: null }),
                })),
                order: vi.fn().mockResolvedValue({ data: tableRows, error: null }),
                then: (resolve: any) => resolve({ data: tableRows, error: null }),
            })),
            insert: vi.fn((payload: any) => {
                if (!mockInsertResults[table]) mockInsertResults[table] = [];
                mockInsertResults[table].push(payload);
                return {
                    select: vi.fn(() => ({
                        single: vi.fn().mockResolvedValue({
                            data: { id: `new-${table}-${mockInsertResults[table].length}` },
                            error: null,
                        }),
                    })),
                    then: (resolve: any) => resolve({ error: null }),
                };
            }),
            update: vi.fn((payload: any) => {
                mockUpdateCalls.push({ table, payload });
                return {
                    eq: vi.fn().mockResolvedValue({ error: null }),
                };
            }),
            upsert: vi.fn((payload: any) => {
                mockUpdateCalls.push({ table, payload });
                return Promise.resolve({ error: null });
            }),
            delete: vi.fn(() => ({
                eq: vi.fn().mockResolvedValue({ error: null }),
            })),
        };
    }),
});

let activeMockClient = createMockAdminClient({});

vi.mock('@/utils/supabase/server', () => ({
    createAdminClient: vi.fn(() => activeMockClient),
}));

vi.mock('../auth', () => ({
    isAdminAuthenticated: () => isAdminMock(),
}));

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
}));

describe('databaseImport utils — CSV/JSON parsing & security', () => {
    it('neutralizes CSV formula injection while keeping valid international phone numbers', () => {
        expect(sanitizeImportString('=CMD|" /C calc"!A0')).not.toMatch(/^=/);
        expect(sanitizeImportString('@SUM(1+1)')).not.toMatch(/^@/);
        expect(sanitizeImportString('+SUM(A1:A2)')).not.toMatch(/^\+/);
        expect(sanitizeImportString('+33 7 58 26 80 44')).toBe('+33 7 58 26 80 44');
        expect(sanitizeImportString('  Ahmed Benali  ')).toBe('Ahmed Benali');
    });

    it('parses French Excel CSV (UTF-8 BOM + semicolon delimiter + quoted fields)', () => {
        const csv =
            '\uFEFFPrénom;Nom de Famille;Genre;Email;Téléphone;Ville\n' +
            '"Ahmed";"Benali";"Homme";"ahmed@example.com";"+33612345678";"Saint-Fons, Lyon"\n';
        const rows = parseCsvText(csv);
        expect(rows).toHaveLength(1);
        expect(rows[0]['Prénom']).toBe('Ahmed');
        expect(rows[0]['Téléphone']).toBe('+33612345678');
        expect(rows[0]['Ville']).toBe('Saint-Fons, Lyon');
    });

    it('validates multi-table JSON bundle template with 0 errors across all 5 tables', () => {
        const json = generateJsonBundleTemplate();
        const bundle = parseAndValidateImportContent({ content: json, format: 'json' });
        expect(bundle.errors).toEqual([]);
        expect(bundle.groups).toHaveLength(1);
        expect(bundle.hotels).toHaveLength(1);
        expect(bundle.hotels[0].rooms).toHaveLength(2);
        expect(bundle.flights).toHaveLength(1);
        expect(bundle.flights[0].segments).toHaveLength(1);
        expect(bundle.pilgrims).toHaveLength(1);
        expect(bundle.hajj_requests).toHaveLength(1);
    });

    it('validates all 5 downloadable CSV templates with 0 errors', () => {
        const entities = ['groups', 'hotels', 'flights', 'pilgrims', 'hajj_requests'] as const;
        for (const entity of entities) {
            const csv = generateCsvTemplate(entity);
            const res = parseAndValidateImportContent({ content: csv, format: 'csv', targetEntity: entity });
            expect(res.errors, `Template CSV for ${entity} should have 0 errors`).toEqual([]);
            expect(res[entity].length).toBe(1);
        }
    });

    it('collects row-level errors without crashing on invalid rows', () => {
        const badCsv = 'Prénom;Nom de Famille;Email\n;SansPrenom;not-an-email\nSara;Ali;sara@example.com\n';
        const res = parseAndValidateImportContent({ content: badCsv, format: 'csv', targetEntity: 'pilgrims' });
        expect(res.pilgrims).toHaveLength(1);
        expect(res.pilgrims[0].first_name).toBe('Sara');
        expect(res.errors).toHaveLength(1);
        expect(res.errors[0].rowIndex).toBe(1);
    });
});

describe('databaseImport Server Actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        isAdminMock.mockResolvedValue(true);
        for (const k of Object.keys(mockInsertResults)) delete mockInsertResults[k];
        mockUpdateCalls.length = 0;
        activeMockClient = createMockAdminClient({
            groups: [{ id: 'grp-existing-1', name: 'Omra Ramadan Lyon' }],
            profiles: [{ id: 'pilg-existing-1', email: 'ahmed.benali@example.com' }],
        });
    });

    it('exports only async functions from "use server" module', async () => {
        const mod = await import('../databaseImport');
        for (const [name, value] of Object.entries(mod)) {
            expect(typeof value, `Export "${name}" must be a function`).toBe('function');
        }
    });

    it('rejects preview and execution when user is not admin', async () => {
        isAdminMock.mockResolvedValue(false);
        const { previewDatabaseImportAction, executeDatabaseImportAction } = await import('../databaseImport');

        const prev = await previewDatabaseImportAction({
            content: generateJsonBundleTemplate(),
            format: 'json',
            duplicateStrategy: 'skip',
        });
        expect(prev.success).toBe(false);
        expect(prev.error).toMatch(/Non autorisé/i);

        const exec = await executeDatabaseImportAction({
            content: generateJsonBundleTemplate(),
            format: 'json',
            duplicateStrategy: 'skip',
            gdprConfirmed: true,
        });
        expect(exec.success).toBe(false);
        expect(exec.error).toMatch(/Non autorisé/i);
    });

    it('computes accurate dry-run counts for skip vs update without writing to DB', async () => {
        const { previewDatabaseImportAction } = await import('../databaseImport');
        const json = generateJsonBundleTemplate();

        const skipPreview = await previewDatabaseImportAction({
            content: json,
            format: 'json',
            duplicateStrategy: 'skip',
        });
        expect(skipPreview.success).toBe(true);
        const groupsSkip = skipPreview.summaries?.find((s) => s.entity === 'groups');
        const pilgrimsSkip = skipPreview.summaries?.find((s) => s.entity === 'pilgrims');
        const hotelsSkip = skipPreview.summaries?.find((s) => s.entity === 'hotels');
        expect(groupsSkip).toMatchObject({ toCreate: 0, toUpdate: 0, toSkip: 1 });
        expect(pilgrimsSkip).toMatchObject({ toCreate: 0, toUpdate: 0, toSkip: 1 });
        expect(hotelsSkip).toMatchObject({ toCreate: 1, toUpdate: 0, toSkip: 0 });
        expect(Object.keys(mockInsertResults)).toHaveLength(0);

        const updatePreview = await previewDatabaseImportAction({
            content: json,
            format: 'json',
            duplicateStrategy: 'update',
        });
        const groupsUpd = updatePreview.summaries?.find((s) => s.entity === 'groups');
        const pilgrimsUpd = updatePreview.summaries?.find((s) => s.entity === 'pilgrims');
        expect(groupsUpd).toMatchObject({ toCreate: 0, toUpdate: 1, toSkip: 0 });
        expect(pilgrimsUpd).toMatchObject({ toCreate: 0, toUpdate: 1, toSkip: 0 });
    });

    it('blocks execution without explicit GDPR confirmation and imports cleanly when confirmed', async () => {
        const { executeDatabaseImportAction } = await import('../databaseImport');
        const json = generateJsonBundleTemplate();

        const noGdpr = await executeDatabaseImportAction({
            content: json,
            format: 'json',
            duplicateStrategy: 'update',
            gdprConfirmed: false,
        });
        expect(noGdpr.success).toBe(false);
        expect(noGdpr.error).toMatch(/RGPD/i);

        const execRes = await executeDatabaseImportAction({
            content: json,
            format: 'json',
            duplicateStrategy: 'update',
            gdprConfirmed: true,
        });
        expect(execRes.success).toBe(true);
        expect(execRes.summaries?.find((s) => s.entity === 'groups')).toMatchObject({ updated: 1, created: 0 });
        expect(execRes.summaries?.find((s) => s.entity === 'hotels')).toMatchObject({ created: 1 });
        expect(execRes.summaries?.find((s) => s.entity === 'flights')).toMatchObject({ created: 1 });
        expect(execRes.summaries?.find((s) => s.entity === 'pilgrims')).toMatchObject({ updated: 1, created: 0 });
        expect(execRes.summaries?.find((s) => s.entity === 'hajj_requests')).toMatchObject({ created: 1 });
        expect(mockInsertResults['rooms']).toBeDefined();
        expect(mockInsertResults['flight_segments']).toBeDefined();
    });
});
