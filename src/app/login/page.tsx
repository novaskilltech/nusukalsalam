'use client';

import { useState, useEffect } from 'react';
import { Mail, ArrowRight, ShieldCheck, AlertCircle, CheckCircle, Lock, Users, User, Calendar } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { sendOtpToPilgrim, verifyPilgrimOtp, loginAdmin } from '@/lib/actions/auth';
import { requestRegistration, getPublicActiveGroups } from '@/lib/actions/concierge';

export default function LoginPage() {
    const [role, setRole] = useState<'pilgrim' | 'agency'>('pilgrim');
    const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
    
    // Agency Sub-tabs
    const [agencySubTab, setAgencySubTab] = useState<'admin' | 'driver'>('admin');
    const [driverLink, setDriverLink] = useState('');
    const [driverPin, setDriverPin] = useState('');

    // Pilgrim Login State
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [step, setStep] = useState<'email' | 'otp'>('email');
    const [otp, setOtp] = useState('');
    const [error, setError] = useState<string | null>(null);

    // Agency Login State
    const [adminPassword, setAdminPassword] = useState('');

    // Register Request State
    const [regForm, setRegForm] = useState({
        email: '',
        firstName: '',
        familyName: '',
        gender: 'M' as 'M' | 'F',
        phone: '',
        message: '',
        isFormerClient: false,
        wantsLoyaltyBenefits: false,
        desiredGroupId: ''
    });
    const [regSuccess, setRegSuccess] = useState(false);
    const [alreadyExistsNotice, setAlreadyExistsNotice] = useState<string | null>(null);

    // Active public groups list
    const [publicGroups, setPublicGroups] = useState<any[]>([]);
    const [airports, setAirports] = useState<string[]>([]);
    const [selectedAirport, setSelectedAirport] = useState('');
    const [filteredGroups, setFilteredGroups] = useState<any[]>([]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('tab') === 'register') {
                setActiveTab('register');
            }
        }

        const fetchGroups = async () => {
            try {
                const res = await getPublicActiveGroups();
                if (res.success && res.groups) {
                    const mapped = res.groups.map((g: any) => {
                        let airport = "AUTRE";
                        const lowerName = g.name.toLowerCase();
                        if (lowerName.includes("paris") || lowerName.includes("cdg") || lowerName.includes("ory")) {
                            airport = "PARIS";
                        } else if (lowerName.includes("lyon") || lowerName.includes("lys")) {
                            airport = "LYON";
                        } else if (lowerName.includes("marseille") || lowerName.includes("mrs")) {
                            airport = "MARSEILLE";
                        } else if (lowerName.includes("bruxelles") || lowerName.includes("bru") || lowerName.includes("brussels")) {
                            airport = "BRUXELLES";
                        } else if (lowerName.includes("nice") || lowerName.includes("nce")) {
                            airport = "NICE";
                        } else if (lowerName.includes("toulouse") || lowerName.includes("tls")) {
                            airport = "TOULOUSE";
                        } else if (lowerName.includes("nantes") || lowerName.includes("nte")) {
                            airport = "NANTES";
                        }
                        return { ...g, airport };
                    });
                    setPublicGroups(mapped);

                    const uniqueAirports = Array.from(new Set(mapped.map((g: any) => g.airport))) as string[];
                    setAirports(uniqueAirports.filter(Boolean).sort());
                }
            } catch (err) {
                console.error("Failed to load departures:", err);
            }
        };
        fetchGroups();
    }, []);

    useEffect(() => {
        if (selectedAirport) {
            const filtered = publicGroups
                .filter((g: any) => g.airport === selectedAirport)
                .sort((a: any, b: any) => new Date(a.departure_date).getTime() - new Date(b.departure_date).getTime());
            setFilteredGroups(filtered);
        } else {
            setFilteredGroups([]);
        }
    }, [selectedAirport, publicGroups]);

    const handleDriverLoginSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        
        let token = '';
        if (driverLink.includes('/shared/transfer/')) {
            const parts = driverLink.split('/shared/transfer/');
            token = parts[1] ? decodeURIComponent(parts[1]).split('?')[0] : '';
        } else {
            token = driverLink.trim();
        }

        if (!token) {
            setError("Le lien de transfert ou jeton fourni est invalide.");
            return;
        }

        if (driverPin.length !== 6) {
            setError("Le code PIN doit comporter 6 chiffres.");
            return;
        }

        sessionStorage.setItem(`driver_pin_${token}`, driverPin);
        window.location.href = `/shared/transfer/${encodeURIComponent(token)}`;
    };

    const handleLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const res = await sendOtpToPilgrim(email);
            if (res.error) {
                setError(res.error);
                setLoading(false);
                return;
            }

            setLoading(false);
            setStep('otp');
        } catch (err) {
            setError("Une erreur est survenue lors de la vérification.");
            setLoading(false);
        }
    };

    const verifyOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            const res = await verifyPilgrimOtp(email, otp);
            if (res.success) {
                window.location.href = '/dashboard';
            } else {
                setError(res.error || "Erreur de connexion.");
                setLoading(false);
            }
        } catch (err) {
            setError("Une erreur est survenue lors de la connexion.");
            setLoading(false);
        }
    };

    const handleAgencyLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        const formData = new FormData();
        formData.append('password', adminPassword);

        try {
            const result = await loginAdmin(formData);
            if (result?.error) {
                setError(result.error);
                setLoading(false);
            } else {
                window.location.href = '/backoffice';
            }
        } catch (err) {
            setError("Erreur d'authentification");
            setLoading(false);
        }
    };

    const handleRegisterSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setAlreadyExistsNotice(null);

        try {
            const res = await requestRegistration(regForm);
            if (res.alreadyRegistered) {
                setAlreadyExistsNotice(res.error || "Votre dossier a déjà été créé. Connectez-vous avec votre e-mail.");
            } else if (res.error) {
                setError(res.error);
            } else {
                setRegSuccess(true);
            }
        } catch (err) {
            setError("Impossible de soumettre votre demande pour le moment.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden">
            {/* Background Orbs */}
            <div className="absolute top-1/4 -left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-1/4 -right-1/4 w-96 h-96 bg-amber-500/5 rounded-full blur-[120px] pointer-events-none" />

            <div className="w-full max-w-[460px] relative z-10">
                <div className="text-center mb-6">
                    <Link href="/" className="inline-flex items-center gap-2 text-2xl font-black tracking-tighter mb-2 text-main uppercase">
                        <Image src="/logo.png" alt="Nusuk Alsalam Logo" width={32} height={32} className="rounded-lg object-contain" />
                        Nusuk <span className="text-[#d7b56d]">Alsalam</span>
                    </Link>
                    <div className="h-1 w-12 bg-emerald-500 mx-auto rounded-full" />
                </div>

                {/* Role Switcher */}
                {step === 'email' && !regSuccess && (
                    <div className="grid grid-cols-2 gap-2 p-1 bg-white/5 border border-white/5 rounded-2xl mb-4">
                        <button
                            onClick={() => { setRole('pilgrim'); setError(null); }}
                            className={`flex items-center justify-center gap-2 py-3 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all ${role === 'pilgrim' ? 'bg-emerald-500 text-[#050605] shadow font-bold' : 'text-dim hover:text-main'}`}
                        >
                            <User className="w-3.5 h-3.5" />
                            Pèlerin
                        </button>
                        <button
                            onClick={() => { setRole('agency'); setError(null); }}
                            className={`flex items-center justify-center gap-2 py-3 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all ${role === 'agency' ? 'bg-emerald-500 text-[#050605] shadow font-bold' : 'text-dim hover:text-main'}`}
                        >
                            <Users className="w-3.5 h-3.5" />
                            Agence
                        </button>
                    </div>
                )}

                {/* Pilgrim Sub-Tabs */}
                {role === 'pilgrim' && step === 'email' && !regSuccess && (
                    <div className="flex gap-2 p-1 bg-white/5 border border-white/5 rounded-2xl mb-6">
                        <button
                            onClick={() => { setActiveTab('login'); setError(null); }}
                            className={`flex-1 py-2.5 text-[9px] font-bold uppercase tracking-widest rounded-lg transition-all ${activeTab === 'login' ? 'bg-white/10 text-main shadow' : 'text-dim hover:text-main'}`}
                        >
                            Connexion
                        </button>
                        <button
                            onClick={() => { setActiveTab('register'); setError(null); }}
                            className={`flex-1 py-2.5 text-[9px] font-bold uppercase tracking-widest rounded-lg transition-all ${activeTab === 'register' ? 'bg-white/10 text-main shadow' : 'text-dim hover:text-main'}`}
                        >
                            Demande de renseignement
                        </button>
                    </div>
                )}

                <div className="glass p-8 md:p-10 rounded-[3rem] border-emerald-500/10 shadow-2xl bg-white/[0.02]">
                    {error && (
                        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-semibold flex items-center gap-3">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {role === 'agency' ? (
                        <div>
                            {/* Agency Sub-Tabs */}
                            <div className="flex gap-2 p-1 bg-white/5 border border-white/5 rounded-2xl mb-6">
                                <button
                                    onClick={() => { setAgencySubTab('admin'); setError(null); }}
                                    className={`flex-1 py-2.5 text-[9px] font-bold uppercase tracking-widest rounded-lg transition-all ${agencySubTab === 'admin' ? 'bg-white/10 text-main shadow' : 'text-dim hover:text-main'}`}
                                >
                                    Administrateur
                                </button>
                                <button
                                    onClick={() => { setAgencySubTab('driver'); setError(null); }}
                                    className={`flex-1 py-2.5 text-[9px] font-bold uppercase tracking-widest rounded-lg transition-all ${agencySubTab === 'driver' ? 'bg-white/10 text-main shadow' : 'text-dim hover:text-main'}`}
                                >
                                    Chauffeur
                                </button>
                            </div>

                            {agencySubTab === 'admin' ? (
                                <>
                                    <div className="mb-8">
                                        <h1 className="text-2xl font-black mb-2 text-main uppercase tracking-tighter">Espace Agence</h1>
                                        <p className="text-sub text-xs leading-relaxed font-light">
                                            Accédez au backoffice d&apos;administration de l&apos;agence Nusuk Alsalam.
                                        </p>
                                    </div>

                                    <form onSubmit={handleAgencyLoginSubmit} className="space-y-6">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-dim ml-4">Mot de passe</label>
                                            <div className="relative">
                                                <Lock className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500/30" />
                                                <input
                                                    required
                                                    type="password"
                                                    value={adminPassword}
                                                    onChange={(e) => setAdminPassword(e.target.value)}
                                                    placeholder="••••••••"
                                                    className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-5 pl-14 rounded-2xl text-sm focus:border-emerald-500/50 outline-none transition-all text-main dark:text-white"
                                                />
                                            </div>
                                        </div>

                                        <button
                                            disabled={loading}
                                            className="w-full bg-emerald-500 hover:bg-emerald-600 dark:hover:bg-emerald-400 text-[#050605] py-5 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-3 shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed group"
                                        >
                                            {loading ? "Connexion..." : "Se connecter"}
                                            {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
                                        </button>
                                    </form>
                                </>
                            ) : (
                                <>
                                    <div className="mb-8">
                                        <h1 className="text-2xl font-black mb-2 text-main uppercase tracking-tighter">Espace Chauffeur</h1>
                                        <p className="text-sub text-xs leading-relaxed font-light">
                                            Entrez le lien de transfert ou le jeton de sécurité et le code PIN associé.
                                        </p>
                                    </div>

                                    <form onSubmit={handleDriverLoginSubmit} className="space-y-6">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-dim ml-4">Lien de transfert ou Jeton</label>
                                            <div className="relative">
                                                <Lock className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500/30" />
                                                <input
                                                    required
                                                    type="text"
                                                    value={driverLink}
                                                    onChange={(e) => setDriverLink(e.target.value)}
                                                    placeholder="https://... ou jeton"
                                                    className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-5 pl-14 rounded-2xl text-sm focus:border-emerald-500/50 outline-none transition-all text-main dark:text-white"
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-dim ml-4">Code PIN à 6 chiffres</label>
                                            <div className="relative">
                                                <Lock className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4" />
                                                <input
                                                    required
                                                    type="password"
                                                    pattern="[0-9]*"
                                                    inputMode="numeric"
                                                    maxLength={6}
                                                    value={driverPin}
                                                    onChange={(e) => {
                                                        const val = e.target.value.replace(/[^0-9]/g, '');
                                                        if (val.length <= 6) setDriverPin(val);
                                                    }}
                                                    placeholder="••••••"
                                                    className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-5 pl-14 rounded-2xl text-sm tracking-[0.4em] font-bold focus:border-emerald-500/50 outline-none transition-all text-main dark:text-white placeholder:opacity-20"
                                                />
                                            </div>
                                        </div>

                                        <button
                                            className="w-full bg-emerald-500 hover:bg-emerald-600 dark:hover:bg-emerald-400 text-[#050605] py-5 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-3 shadow-lg shadow-emerald-500/20 group"
                                        >
                                            Valider & Entrer
                                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                        </button>
                                    </form>
                                </>
                            )}
                        </div>
                    ) : activeTab === 'login' ? (
                        step === 'email' ? (
                            <>
                                <div className="mb-8">
                                    <h1 className="text-2xl font-black mb-2 text-main uppercase tracking-tighter">Espace Pèlerin</h1>
                                    <p className="text-sub text-xs leading-relaxed font-light">
                                        Entrez votre e-mail pour accéder à votre espace de voyage sécurisé.
                                    </p>
                                </div>

                                <form onSubmit={handleLoginSubmit} className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-dim ml-4">Adresse Email</label>
                                        <div className="relative">
                                            <Mail className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500/30" />
                                            <input
                                                required
                                                type="email"
                                                value={email}
                                                onChange={(e) => setEmail(e.target.value)}
                                                placeholder="exemple@site.com"
                                                autoComplete="off"
                                                className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-5 pl-14 rounded-2xl text-sm focus:border-emerald-500/50 outline-none transition-all text-main dark:text-white"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        disabled={loading}
                                        className="w-full bg-emerald-500 hover:bg-emerald-600 dark:hover:bg-emerald-400 text-[#050605] py-5 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-3 shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed group"
                                    >
                                        {loading ? "Vérification..." : "Recevoir mon code"}
                                        {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
                                    </button>
                                </form>
                            </>
                        ) : (
                            <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                                <div className="mb-8">
                                    <h1 className="text-2xl font-black mb-2 text-main uppercase tracking-tighter">Code de sécurité</h1>
                                    <p className="text-sub text-xs leading-relaxed font-light">
                                        Saisissez le code de connexion temporaire envoyé à <span className="text-emerald-500 font-bold">{email}</span>.
                                    </p>
                                </div>

                                <form onSubmit={verifyOtp} className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-dim ml-4">Code à 8 chiffres</label>
                                        <div className="relative">
                                            <ShieldCheck className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500/30" />
                                            <input
                                                required
                                                type="text"
                                                maxLength={8}
                                                value={otp}
                                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                                                placeholder="78692100"
                                                className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-5 pl-14 rounded-2xl text-2xl tracking-[0.5em] font-black focus:border-emerald-500/50 outline-none transition-all text-main dark:text-white placeholder:opacity-20"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        disabled={loading}
                                        className="w-full bg-emerald-500 hover:bg-emerald-600 dark:hover:bg-emerald-400 text-[#050605] py-5 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-3 shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                                    >
                                        {loading ? "Vérification..." : "Vérifier & Entrer"}
                                    </button>
                                </form>

                                <button
                                    onClick={() => setStep('email')}
                                    className="w-full mt-6 text-[10px] font-black uppercase tracking-widest text-dim hover:text-emerald-500 transition-colors"
                                >
                                    ← Modifier l'adresse email
                                </button>
                            </div>
                        )
                    ) : regSuccess ? (
                        <div className="text-center py-6 animate-in zoom-in-95 duration-500">
                            <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-emerald-500/20">
                                <CheckCircle className="w-8 h-8 text-emerald-500" />
                            </div>
                            <h2 className="text-2xl font-black uppercase tracking-tighter mb-3 text-main">Demande reçue</h2>
                            <p className="text-sub text-xs leading-relaxed mb-8">
                                Votre demande de renseignement a été transmise avec succès. Notre équipe vous recontactera sous peu par e-mail, téléphone ou WhatsApp.
                            </p>
                            <button
                                onClick={() => { setRegSuccess(false); setActiveTab('login'); }}
                                className="px-8 py-4 bg-emerald-500 text-[#050605] rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-400 transition-all"
                            >
                                Retour à la connexion
                            </button>
                        </div>
                    ) : alreadyExistsNotice ? (
                        <div className="text-center py-6 space-y-6 animate-in zoom-in-95 duration-500">
                            <div className="w-16 h-16 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto border border-amber-500/30">
                                <User className="w-8 h-8 text-amber-400" />
                            </div>
                            <div>
                                <h2 className="text-xl font-black uppercase tracking-tighter mb-2 text-main">Dossier Déjà Existant</h2>
                                <p className="text-dim text-xs leading-relaxed font-normal px-2">
                                    {alreadyExistsNotice}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setEmail(regForm.email);
                                    setActiveTab('login');
                                    setAlreadyExistsNotice(null);
                                    setError(null);
                                }}
                                className="w-full bg-emerald-500 hover:bg-emerald-400 text-[#050605] py-4 rounded-xl font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-3 shadow-lg shadow-emerald-500/20"
                            >
                                Se connecter directement <ArrowRight className="w-4 h-4" />
                            </button>
                        </div>
                    ) : (
                        <div>
                            <div className="mb-8">
                                <h1 className="text-2xl font-black mb-2 text-main uppercase tracking-tighter">Demande de renseignement</h1>
                                <p className="text-sub text-xs leading-relaxed font-light">
                                    Veuillez renseigner vos coordonnées et votre requête afin que notre équipe puisse vous recontacter.
                                </p>
                            </div>

                            {/* Planified departures catalog list */}
                            {publicGroups.length > 0 && (
                                <div className="mb-6 space-y-2">
                                    <label className="text-[9px] font-black uppercase tracking-widest text-dim ml-1">Départs Planifiés & Tarifs</label>
                                    <div className="grid grid-cols-1 gap-2 max-h-[160px] overflow-y-auto pr-1">
                                        {publicGroups.map((grp) => (
                                            <div key={grp.id} className="flex justify-between items-center bg-white/5 border border-emerald-500/10 p-3.5 rounded-2xl">
                                                <div className="flex items-center gap-2.5">
                                                    <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                                                    <div className="text-left">
                                                        <p className="text-[10px] font-black text-main uppercase tracking-tight">{grp.name}</p>
                                                        <p className="text-[8px] text-dim">{new Date(grp.departure_date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[11px] font-black text-emerald-500">
                                                        {grp.price ? `${Number(grp.price).toLocaleString('fr-FR')} €` : 'Sur demande'}
                                                    </p>
                                                    <span className={`text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md ${grp.status === 'Complet' ? 'bg-blue-500/10 text-blue-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                                                        {grp.status}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <form onSubmit={handleRegisterSubmit} className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Prénom</label>
                                        <input
                                            required
                                            type="text"
                                            value={regForm.firstName}
                                            onChange={(e) => setRegForm({ ...regForm, firstName: e.target.value })}
                                            placeholder="Karim"
                                            className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-4 rounded-xl text-xs focus:border-emerald-500/50 outline-none text-main"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Nom</label>
                                        <input
                                            required
                                            type="text"
                                            value={regForm.familyName}
                                            onChange={(e) => setRegForm({ ...regForm, familyName: e.target.value })}
                                            placeholder="Dupont"
                                            className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-4 rounded-xl text-xs focus:border-emerald-500/50 outline-none text-main"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Genre</label>
                                    <div className="flex gap-4">
                                        <button
                                            type="button"
                                            onClick={() => setRegForm({ ...regForm, gender: 'M' })}
                                            className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all border ${regForm.gender === 'M' ? 'bg-emerald-500 border-emerald-500 text-[#050605]' : 'border-white/10 text-dim'}`}
                                        >
                                            Homme
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setRegForm({ ...regForm, gender: 'F' })}
                                            className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all border ${regForm.gender === 'F' ? 'bg-emerald-500 border-emerald-500 text-[#050605]' : 'border-white/10 text-dim'}`}
                                        >
                                            Femme
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Adresse E-mail</label>
                                    <input
                                        required
                                        type="email"
                                        value={regForm.email}
                                        onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                                        placeholder="exemple@site.com"
                                        autoComplete="off"
                                        className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-4 rounded-xl text-xs focus:border-emerald-500/50 outline-none text-main"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Numéro de Téléphone</label>
                                    <input
                                        required
                                        type="tel"
                                        value={regForm.phone}
                                        onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                                        placeholder="+33 6 12 34 56 78"
                                        className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-4 rounded-xl text-xs focus:border-emerald-500/50 outline-none text-main"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Aéroport / Ville de départ</label>
                                        <select
                                            value={selectedAirport}
                                            onChange={(e) => {
                                                setSelectedAirport(e.target.value);
                                                setRegForm({ ...regForm, desiredGroupId: '' });
                                            }}
                                            className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-4 rounded-xl text-xs focus:border-emerald-500/50 outline-none text-main"
                                        >
                                            <option value="" className="bg-[#0a0e0c] text-dim">-- Sélectionner une ville --</option>
                                            {airports.map((ap) => (
                                                <option key={ap} value={ap} className="bg-[#0a0e0c] text-main">{ap}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Date de départ (chronologique)</label>
                                        <select
                                            disabled={!selectedAirport}
                                            value={regForm.desiredGroupId}
                                            onChange={(e) => setRegForm({ ...regForm, desiredGroupId: e.target.value })}
                                            className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-4 rounded-xl text-xs focus:border-emerald-500/50 outline-none text-main disabled:opacity-50"
                                        >
                                            <option value="" className="bg-[#0a0e0c] text-dim">-- Sélectionner une date --</option>
                                            {filteredGroups.map((grp) => (
                                                <option key={grp.id} value={grp.id} className="bg-[#0a0e0c] text-main">
                                                    {new Date(grp.departure_date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} - {grp.name} {grp.price ? `(${Number(grp.price).toLocaleString('fr-FR')} €)` : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[9px] font-black uppercase tracking-[0.2em] text-dim ml-4">Votre message / Requête</label>
                                    <textarea
                                        required
                                        rows={3}
                                        value={regForm.message}
                                        onChange={(e) => setRegForm({ ...regForm, message: e.target.value })}
                                        placeholder="Décrivez votre demande d'informations ou votre projet de voyage..."
                                        className="w-full bg-[#0a0e0c] dark:bg-white/5 border border-emerald-500/10 p-4 rounded-xl text-xs focus:border-emerald-500/50 outline-none text-main resize-none"
                                    />
                                </div>

                                <div className="flex flex-col gap-3 py-2">
                                    <label className="flex items-center gap-3 cursor-pointer group">
                                        <input
                                            type="checkbox"
                                            checked={regForm.isFormerClient}
                                            onChange={(e) => setRegForm({ ...regForm, isFormerClient: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-5 h-5 rounded border border-emerald-500/20 bg-white/5 flex items-center justify-center peer-checked:bg-emerald-500 peer-checked:border-emerald-500 transition-all">
                                            <CheckCircle className="w-3.5 h-3.5 text-[#050605] hidden peer-checked:block" />
                                        </div>
                                        <span className="text-[11px] text-dim group-hover:text-main transition-colors">Je suis un ancien client de l'agence</span>
                                    </label>

                                    <label className="flex items-center gap-3 cursor-pointer group">
                                        <input
                                            type="checkbox"
                                            checked={regForm.wantsLoyaltyBenefits}
                                            onChange={(e) => setRegForm({ ...regForm, wantsLoyaltyBenefits: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-5 h-5 rounded border border-emerald-500/20 bg-white/5 flex items-center justify-center peer-checked:bg-emerald-500 peer-checked:border-emerald-500 transition-all">
                                            <CheckCircle className="w-3.5 h-3.5 text-[#050605] hidden peer-checked:block" />
                                        </div>
                                        <span className="text-[11px] text-dim group-hover:text-main transition-colors">Je souhaite bénéficier des avantages du club de fidélité</span>
                                    </label>
                                </div>

                                <button
                                    disabled={loading}
                                    className="w-full bg-emerald-500 hover:bg-emerald-600 dark:hover:bg-emerald-400 text-[#050605] py-4 rounded-xl font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-3 shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                                >
                                    {loading ? "Soumission..." : "Soumettre ma demande"}
                                </button>
                            </form>
                        </div>
                    )}
                </div>

                <div className="mt-6 text-center">
                    <p className="text-[9px] text-dim font-black uppercase tracking-widest flex items-center justify-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> PROTECTION PAR SUPABASE AUTH & MFA
                    </p>
                </div>
            </div>
        </div>
    );
}
