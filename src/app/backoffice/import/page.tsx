'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import {
    Database,
    Upload,
    Download,
    FileJson,
    FileSpreadsheet,
    CheckCircle2,
    AlertTriangle,
    ShieldCheck,
    Loader2,
    ArrowRight,
    RefreshCw,
} from 'lucide-react';
import {
    previewDatabaseImportAction,
    executeDatabaseImportAction,
    exportFullDatabaseJsonAction,
    type ImportPreviewResult,
    type ImportExecutionResult,
} from '@/lib/actions/databaseImport';
import {
    IMPORT_ENTITY_LABELS,
    MAX_IMPORT_BYTES,
    generateCsvTemplate,
    generateJsonBundleTemplate,
    type DuplicateStrategy,
    type ImportEntityType,
} from '@/lib/utils/databaseImport';

const ENTITIES: ImportEntityType[] = ['pilgrims', 'groups', 'hotels', 'flights', 'hajj_requests'];

const ENTITY_LINKS: Record<ImportEntityType, string> = {
    pilgrims: '/backoffice/concierge',
    groups: '/backoffice/groups',
    hotels: '/backoffice/logistics/hotels',
    flights: '/backoffice/logistics/flights',
    hajj_requests: '/backoffice/hajj',
};

export default function BackofficeImportPage() {
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [importMode, setImportMode] = useState<'multi_json' | 'single_table'>('multi_json');
    const [targetEntity, setTargetEntity] = useState<ImportEntityType>('pilgrims');
    const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip');

    const [fileName, setFileName] = useState<string>('');
    const [fileFormat, setFileFormat] = useState<'csv' | 'json'>('json');
    const [fileContent, setFileContent] = useState<string>('');

    const [analyzing, setAnalyzing] = useState(false);
    const [executing, setExecuting] = useState(false);
    const [exportingFull, setExportingFull] = useState(false);
    const [gdprConfirmed, setGdprConfirmed] = useState(false);

    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
    const [execution, setExecution] = useState<ImportExecutionResult | null>(null);

    const triggerDownload = (content: string, filename: string, mime: string) => {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    };

    const handleDownloadCsvTemplate = (entity: ImportEntityType) => {
        triggerDownload(
            generateCsvTemplate(entity),
            `nusuk-alsalam-modele-${entity}.csv`,
            'text/csv;charset=utf-8;'
        );
    };

    const handleDownloadJsonTemplate = () => {
        triggerDownload(
            generateJsonBundleTemplate(),
            'nusuk-alsalam-modele-complet.json',
            'application/json;charset=utf-8;'
        );
    };

    const handleExportFullBackup = async () => {
        setExportingFull(true);
        setErrorMsg(null);
        try {
            const res = await exportFullDatabaseJsonAction();
            if (!res.success || !res.data) {
                setErrorMsg(res.error || "Erreur lors de l'export complet.");
                return;
            }
            const today = new Date().toISOString().split('T')[0];
            triggerDownload(
                JSON.stringify(res.data, null, 2),
                `nusuk-alsalam-backup-complet-${today}.json`,
                'application/json;charset=utf-8;'
            );
        } catch {
            setErrorMsg("Erreur lors de la génération de l'export JSON.");
        } finally {
            setExportingFull(false);
        }
    };

    const runPreview = async (
        content: string,
        format: 'csv' | 'json',
        entity: ImportEntityType | undefined,
        strategy: DuplicateStrategy
    ) => {
        setAnalyzing(true);
        setErrorMsg(null);
        setPreview(null);
        setExecution(null);
        setGdprConfirmed(false);

        try {
            const res = await previewDatabaseImportAction({
                content,
                format,
                targetEntity: entity,
                duplicateStrategy: strategy,
            });
            if (!res.success) {
                setErrorMsg(res.error || "Impossible d'analyser le fichier.");
            } else {
                setPreview(res);
            }
        } catch {
            setErrorMsg("Erreur serveur lors de l'analyse du fichier.");
        } finally {
            setAnalyzing(false);
        }
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const inputEl = e.target;
        const file = inputEl.files?.[0];
        if (!file) return;

        setErrorMsg(null);
        setPreview(null);
        setExecution(null);

        if (file.size > MAX_IMPORT_BYTES) {
            setErrorMsg('Le fichier dépasse la limite autorisée de 5 Mo.');
            inputEl.value = '';
            return;
        }

        const lower = file.name.toLowerCase();
        const isCsv = lower.endsWith('.csv') || file.type === 'text/csv';
        const isJson = lower.endsWith('.json') || file.type === 'application/json';
        if (!isCsv && !isJson) {
            setErrorMsg('Format non supporté. Sélectionnez un fichier .csv ou .json.');
            inputEl.value = '';
            return;
        }

        const detectedFormat: 'csv' | 'json' = isCsv ? 'csv' : 'json';
        if (isCsv && importMode === 'multi_json') {
            setImportMode('single_table');
        }

        const text = await file.text();
        setFileName(file.name);
        setFileFormat(detectedFormat);
        setFileContent(text);
        inputEl.value = '';

        await runPreview(
            text,
            detectedFormat,
            detectedFormat === 'csv' || importMode === 'single_table' ? targetEntity : undefined,
            duplicateStrategy
        );
    };

    const handleStrategyChange = async (next: DuplicateStrategy) => {
        setDuplicateStrategy(next);
        if (fileContent) {
            await runPreview(
                fileContent,
                fileFormat,
                fileFormat === 'csv' || importMode === 'single_table' ? targetEntity : undefined,
                next
            );
        }
    };

    const handleTargetEntityChange = async (next: ImportEntityType) => {
        setTargetEntity(next);
        if (fileContent && (fileFormat === 'csv' || importMode === 'single_table')) {
            await runPreview(fileContent, fileFormat, next, duplicateStrategy);
        }
    };

    const handleExecuteImport = async () => {
        if (!fileContent || !gdprConfirmed) return;
        setExecuting(true);
        setErrorMsg(null);
        try {
            const res = await executeDatabaseImportAction({
                content: fileContent,
                format: fileFormat,
                targetEntity: fileFormat === 'csv' || importMode === 'single_table' ? targetEntity : undefined,
                duplicateStrategy,
                gdprConfirmed,
            });
            if (!res.success) {
                setErrorMsg(res.error || "Erreur lors de l'importation.");
            } else {
                setExecution(res);
            }
        } catch {
            setErrorMsg("Erreur inattendue lors de l'importation en base.");
        } finally {
            setExecuting(false);
        }
    };

    const handleReset = () => {
        setFileName('');
        setFileContent('');
        setPreview(null);
        setExecution(null);
        setErrorMsg(null);
        setGdprConfirmed(false);
    };

    return (
        <div className="max-w-6xl mx-auto p-6 md:p-10 space-y-8 pb-16">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-amber-500 mb-2">
                        <Database className="w-3.5 h-3.5" />
                        Administration Base de Données
                    </div>
                    <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tighter text-main">
                        Import / Export <span className="text-emerald-500">CSV &amp; JSON</span>
                    </h1>
                    <p className="text-dim text-xs md:text-sm mt-1">
                        Importez une base multi-tables (Groupes, Hôtels, Vols, Pèlerins, Hajj) ou une table CSV avec aperçu obligatoire avant écriture.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={handleExportFullBackup}
                    disabled={exportingFull}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-500 font-black uppercase tracking-wider text-[10px] transition-all disabled:opacity-50"
                >
                    {exportingFull ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    Exporter la base complète (JSON)
                </button>
            </header>

            {errorMsg && (
                <div className="flex items-start gap-3 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* Étape 1 : Mode, doublons, modèles & upload */}
            <section className="glass p-6 md:p-8 rounded-[2.5rem] border border-emerald-500/10 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-emerald-500/10 pb-5">
                    <div>
                        <h2 className="text-lg font-black uppercase tracking-tight text-main">
                            1. Configurer &amp; Charger un fichier
                        </h2>
                        <p className="text-xs text-dim">Formats acceptés : <code>.json</code> (multi-tables ou tableau) et <code>.csv</code> (UTF-8, séparateur <code>,</code> ou <code>;</code> Excel FR) · Max 5 Mo / 1 000 lignes par table.</p>
                    </div>
                    {fileName && (
                        <button
                            type="button"
                            onClick={handleReset}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-500/20 text-[10px] font-black uppercase tracking-wider text-dim hover:text-main transition-colors"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Réinitialiser
                        </button>
                    )}
                </div>

                {/* Mode selector */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button
                        type="button"
                        onClick={() => setImportMode('multi_json')}
                        className={`p-5 rounded-2xl border text-left transition-all ${
                            importMode === 'multi_json'
                                ? 'border-emerald-500 bg-emerald-500/10'
                                : 'border-emerald-500/10 hover:border-emerald-500/30'
                        }`}
                    >
                        <div className="flex items-center gap-2.5 mb-1.5">
                            <FileJson className="w-5 h-5 text-emerald-500" />
                            <span className="font-black text-sm uppercase text-main">Base complète (JSON multi-tables)</span>
                        </div>
                        <p className="text-xs text-dim leading-relaxed">
                            Importe simultanément Groupes, Hôtels (+ chambres), Vols (+ escales), Pèlerins et Demandes Hajj dans l’ordre des dépendances.
                        </p>
                    </button>

                    <button
                        type="button"
                        onClick={() => setImportMode('single_table')}
                        className={`p-5 rounded-2xl border text-left transition-all ${
                            importMode === 'single_table'
                                ? 'border-emerald-500 bg-emerald-500/10'
                                : 'border-emerald-500/10 hover:border-emerald-500/30'
                        }`}
                    >
                        <div className="flex items-center gap-2.5 mb-1.5">
                            <FileSpreadsheet className="w-5 h-5 text-amber-500" />
                            <span className="font-black text-sm uppercase text-main">Table unique (CSV Excel ou JSON)</span>
                        </div>
                        <p className="text-xs text-dim leading-relaxed">
                            Idéal pour importer un fichier Excel/CSV de Pèlerins, Groupes, Hôtels, Vols ou Demandes Hajj (compatible avec l’export Conciergerie).
                        </p>
                    </button>
                </div>

                {/* Table cible si mode table unique ou CSV */}
                {(importMode === 'single_table' || fileFormat === 'csv') && (
                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-dim block">
                            Table cible pour l’import CSV / tableau JSON
                        </label>
                        <div className="flex flex-wrap gap-2">
                            {ENTITIES.map((ent) => (
                                <button
                                    key={ent}
                                    type="button"
                                    onClick={() => handleTargetEntityChange(ent)}
                                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                                        targetEntity === ent
                                            ? 'bg-emerald-500 text-white border-emerald-500 shadow-md'
                                            : 'border-emerald-500/20 text-dim hover:text-main'
                                    }`}
                                >
                                    {IMPORT_ENTITY_LABELS[ent]}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Stratégie doublons */}
                <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-dim block">
                        Stratégie en cas de doublon (e-mail pèlerin, nom de groupe, hôtel/ville, vol)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => handleStrategyChange('skip')}
                            className={`p-4 rounded-2xl border text-left transition-all ${
                                duplicateStrategy === 'skip'
                                    ? 'border-emerald-500 bg-emerald-500/10'
                                    : 'border-emerald-500/10 hover:border-emerald-500/30'
                            }`}
                        >
                            <div className="text-xs font-black uppercase text-main">
                                Ignorer les doublons (recommandé)
                            </div>
                            <p className="text-[11px] text-dim mt-1">
                                Ajoute uniquement les nouvelles entrées et conserve intactes les fiches déjà existantes.
                            </p>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleStrategyChange('update')}
                            className={`p-4 rounded-2xl border text-left transition-all ${
                                duplicateStrategy === 'update'
                                    ? 'border-amber-500 bg-amber-500/10'
                                    : 'border-emerald-500/10 hover:border-amber-500/30'
                            }`}
                        >
                            <div className="text-xs font-black uppercase text-main">
                                Mettre à jour les fiches existantes
                            </div>
                            <p className="text-[11px] text-dim mt-1">
                                Crée les nouvelles entrées et met à jour les champs des doublons correspondants.
                            </p>
                        </button>
                    </div>
                </div>

                {/* Modèles téléchargeables */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-dim mr-2">
                        Modèles prêts à remplir :
                    </span>
                    <button
                        type="button"
                        onClick={handleDownloadJsonTemplate}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-bold text-main transition-colors"
                    >
                        <Download className="w-3 h-3 text-emerald-500" />
                        Modèle JSON Multi-tables
                    </button>
                    {ENTITIES.map((ent) => (
                        <button
                            key={ent}
                            type="button"
                            onClick={() => handleDownloadCsvTemplate(ent)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-amber-500/10 border border-emerald-500/15 text-[10px] font-bold text-dim hover:text-main transition-colors"
                        >
                            <FileSpreadsheet className="w-3 h-3 text-amber-500" />
                            CSV {IMPORT_ENTITY_LABELS[ent]}
                        </button>
                    ))}
                </div>

                {/* Zone d'upload */}
                <div className="pt-2">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.json,text/csv,application/json"
                        onChange={handleFileSelect}
                        className="hidden"
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={analyzing || executing}
                        className="w-full py-10 px-6 rounded-3xl border-2 border-dashed border-emerald-500/25 hover:border-emerald-500 hover:bg-emerald-500/[0.03] transition-all flex flex-col items-center justify-center gap-3 text-center disabled:opacity-50"
                    >
                        {analyzing ? (
                            <>
                                <Loader2 className="w-9 h-9 text-emerald-500 animate-spin" />
                                <span className="text-xs font-black uppercase tracking-widest text-emerald-500">
                                    Analyse et vérification (Dry-Run) en cours...
                                </span>
                            </>
                        ) : (
                            <>
                                <Upload className="w-9 h-9 text-emerald-500" />
                                <div className="space-y-1">
                                    <p className="text-sm font-black uppercase tracking-wider text-main">
                                        {fileName ? `Fichier chargé : ${fileName} (cliquer pour changer)` : 'Sélectionner un fichier CSV ou JSON'}
                                    </p>
                                    <p className="text-xs text-dim">
                                        Aucune modification en base tant que vous n’avez pas validé l’aperçu ci-dessous.
                                    </p>
                                </div>
                            </>
                        )}
                    </button>
                </div>
            </section>

            {/* Étape 2 : Aperçu Dry-Run & Confirmation RGPD */}
            {preview && !execution && (
                <section className="glass p-6 md:p-8 rounded-[2.5rem] border border-emerald-500/20 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-500/10 pb-4">
                        <div>
                            <h2 className="text-lg font-black uppercase tracking-tight text-main">
                                2. Aperçu avant écriture (Dry-Run)
                            </h2>
                            <p className="text-xs text-dim">
                                Vérifiez les opérations calculées avant toute insertion ou mise à jour dans Supabase.
                            </p>
                        </div>
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 text-[10px] font-black uppercase tracking-widest w-fit">
                            {preview.totalToWrite || 0} écriture(s) prévue(s)
                        </span>
                    </div>

                    {preview.summaries && preview.summaries.length > 0 ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="border-b border-emerald-500/15 text-[10px] uppercase tracking-wider text-dim">
                                        <th className="py-3 pr-4">Table</th>
                                        <th className="py-3 px-3">Valides</th>
                                        <th className="py-3 px-3 text-emerald-500">À créer</th>
                                        <th className="py-3 px-3 text-amber-500">À mettre à jour</th>
                                        <th className="py-3 px-3 text-dim">Doublons ignorés</th>
                                        <th className="py-3 pl-3">Échantillon</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-emerald-500/10">
                                    {preview.summaries.map((s) => (
                                        <tr key={s.entity}>
                                            <td className="py-3 pr-4 font-black text-main uppercase">
                                                {IMPORT_ENTITY_LABELS[s.entity]}
                                            </td>
                                            <td className="py-3 px-3 font-bold text-main">{s.validCount}</td>
                                            <td className="py-3 px-3 font-black text-emerald-500">+{s.toCreate}</td>
                                            <td className="py-3 px-3 font-black text-amber-500">↻ {s.toUpdate}</td>
                                            <td className="py-3 px-3 text-dim">{s.toSkip}</td>
                                            <td className="py-3 pl-3 text-[11px] text-dim">
                                                {s.sampleLabels.join(' · ')}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-semibold">
                            Aucune ligne valide à importer dans ce fichier. Vérifiez les erreurs ci-dessous.
                        </div>
                    )}

                    {/* Erreurs de validation ligne par ligne */}
                    {preview.errors && preview.errors.length > 0 && (
                        <div className="p-5 rounded-2xl bg-red-500/5 border border-red-500/25 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-black uppercase text-red-400">
                                <AlertTriangle className="w-4 h-4" />
                                {preview.errors.length} ligne(s) ignorée(s) pour erreur de format
                            </div>
                            <ul className="space-y-1 text-[11px] text-red-300 max-h-48 overflow-y-auto">
                                {preview.errors.slice(0, 50).map((err, idx) => (
                                    <li key={idx}>
                                        <strong>[{IMPORT_ENTITY_LABELS[err.entity]}]</strong>{' '}
                                        {err.rowIndex > 0 ? `Ligne ${err.rowIndex} : ` : ''}
                                        {err.message}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Case RGPD obligatoire */}
                    <label className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={gdprConfirmed}
                            onChange={(e) => setGdprConfirmed(e.target.checked)}
                            className="mt-1 w-4 h-4 accent-emerald-500 rounded"
                        />
                        <span className="text-xs text-sub leading-relaxed">
                            <strong className="text-main flex items-center gap-1.5 mb-0.5">
                                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                Confirmation RGPD obligatoire (Art. 6 &amp; Art. 9)
                            </strong>
                            Je confirme que les données contenues dans ce fichier proviennent légitimement de l’agence{' '}
                            <strong>Nusuk Alsalam</strong> (clients, pèlerins ou prospects informés) et que je suis autorisé(e) à les importer dans ce Backoffice.
                        </span>
                    </label>

                    {/* Bouton exécution */}
                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={handleReset}
                            className="px-5 py-3 rounded-2xl border border-emerald-500/20 text-xs font-black uppercase tracking-wider text-dim hover:text-main transition-colors"
                        >
                            Annuler
                        </button>
                        <button
                            type="button"
                            onClick={handleExecuteImport}
                            disabled={executing || !gdprConfirmed || !preview.totalToWrite}
                            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {executing ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Importation en cours...
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="w-4 h-4" />
                                    Confirmer et importer ({preview.totalToWrite || 0})
                                </>
                            )}
                        </button>
                    </div>
                </section>
            )}

            {/* Étape 3 : Rapport final d'exécution */}
            {execution && (
                <section className="glass p-6 md:p-8 rounded-[2.5rem] border border-emerald-500/30 space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
                            <CheckCircle2 className="w-7 h-7" />
                        </div>
                        <div>
                            <h2 className="text-xl font-black uppercase tracking-tight text-main">
                                Importation terminée
                            </h2>
                            <p className="text-xs text-dim">
                                Les données ont été enregistrées dans Supabase et les écrans du Backoffice sont actualisés.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {(execution.summaries || []).map((s) => (
                            <div
                                key={s.entity}
                                className="p-5 rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.03] space-y-3"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="font-black text-xs uppercase tracking-wider text-main">
                                        {IMPORT_ENTITY_LABELS[s.entity]}
                                    </span>
                                    <Link
                                        href={ENTITY_LINKS[s.entity]}
                                        className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-500 hover:underline"
                                    >
                                        Voir <ArrowRight className="w-3 h-3" />
                                    </Link>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div>
                                        <span className="text-dim block text-[10px]">Créés</span>
                                        <span className="font-black text-emerald-500 text-lg">+{s.created}</span>
                                    </div>
                                    <div>
                                        <span className="text-dim block text-[10px]">Mis à jour</span>
                                        <span className="font-black text-amber-500 text-lg">{s.updated}</span>
                                    </div>
                                    <div>
                                        <span className="text-dim block text-[10px]">Ignorés</span>
                                        <span className="font-bold text-dim">{s.skipped}</span>
                                    </div>
                                    <div>
                                        <span className="text-dim block text-[10px]">Échecs</span>
                                        <span className={`font-bold ${s.failed > 0 ? 'text-red-400' : 'text-dim'}`}>{s.failed}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {execution.errors && execution.errors.length > 0 && (
                        <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/20 text-xs text-red-300 space-y-1">
                            <p className="font-black uppercase text-red-400">
                                Détails des lignes rejetées ({execution.errors.length}) :
                            </p>
                            <ul className="space-y-1 max-h-40 overflow-y-auto text-[11px]">
                                {execution.errors.slice(0, 50).map((err, idx) => (
                                    <li key={idx}>
                                        <strong>[{IMPORT_ENTITY_LABELS[err.entity]}]</strong>{' '}
                                        {err.rowIndex > 0 ? `Ligne ${err.rowIndex} : ` : ''}
                                        {err.message}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={handleReset}
                            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest transition-all"
                        >
                            <Upload className="w-4 h-4" />
                            Nouvel import
                        </button>
                    </div>
                </section>
            )}
        </div>
    );
}
