import { Compass, Calendar, Hotel, Plane, FileText, AlertCircle, CheckCircle2, HelpCircle, Users, Shield, ShoppingBag, Clock, Bus, Utensils, Coffee, Sparkles, Navigation, MapPin } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import nextDynamic from 'next/dynamic';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { getPilgrimDashboardData, getFutureDepartures, getDepartureRequest, resolvePilgrimIdByEmail } from '@/lib/actions/logistics';
import { checkFeedbackStatus } from '@/lib/actions/feedback';
import Countdown from '@/components/Countdown';
import DepartureRequestForm from './_components/DepartureRequestForm';

export const dynamic = 'force-dynamic';

const DownloadJournalButton = nextDynamic(
    () => import('../backoffice/groups/[id]/_components/DownloadJournalButton'),
    { ssr: false }
);

const PermissionConsent = nextDynamic(
    () => import('./_components/PermissionConsent'),
    { ssr: false }
);

import { isAdminAuthenticated } from '@/lib/actions/auth';
import { verifyPilgrimCookie } from '@/lib/utils/authProtection';
import ChecklistEditor from './_components/ChecklistEditor';
import PaymentManager from './_components/PaymentManager';

export default async function Dashboard({ searchParams }: { searchParams: { pilgrimId?: string } }) {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const pilgrimCookieId = verifyPilgrimCookie(cookies().get('pilgrim_id')?.value);

    const isAdmin = await isAdminAuthenticated();
    const userPilgrimId = user ? await resolvePilgrimIdByEmail(user.id, user.email || undefined) : null;
    const currentPilgrimId = pilgrimCookieId || userPilgrimId || 'demo-pilgrim-id';

    let targetPilgrimId = currentPilgrimId;
    let isPreview = isAdmin && !!searchParams?.pilgrimId;
    let isFamilyPreview = false;

    // Check if logged in user is family head
    let isCurrentUserHead = false;
    if (currentPilgrimId && currentPilgrimId !== 'demo-pilgrim-id') {
        const { data: currentPilgrim } = await supabase
            .from('pilgrims')
            .select('id, family_head_id')
            .eq('id', currentPilgrimId)
            .maybeSingle();
        if (currentPilgrim && (!currentPilgrim.family_head_id || currentPilgrim.family_head_id === currentPilgrim.id)) {
            isCurrentUserHead = true;
        }
    }

    if (searchParams?.pilgrimId && !isAdmin) {
        // Authenticate family head check
        const { data: requestedPilgrim } = await supabase
            .from('pilgrims')
            .select('id, family_head_id')
            .eq('id', searchParams.pilgrimId)
            .maybeSingle();
            
        if (requestedPilgrim) {
            const requestedHeadId = requestedPilgrim.family_head_id || requestedPilgrim.id;

            // They must share the same family folder and the current logged-in user must be the head
            if (currentPilgrimId === requestedHeadId && isCurrentUserHead) {
                targetPilgrimId = searchParams.pilgrimId;
                isFamilyPreview = true;
            }
        }
    } else if (isPreview) {
        targetPilgrimId = searchParams.pilgrimId!;
    }
    
    // Rapatriement des données réelles ou de démo via l'action
    const data = await getPilgrimDashboardData(targetPilgrimId, (isPreview || isFamilyPreview) ? undefined : (user?.email || undefined));
    const feedbackStatus = await checkFeedbackStatus(targetPilgrimId, (isPreview || isFamilyPreview) ? undefined : (user?.email || undefined));

    let futureDepartures: any[] = [];
    let existingRequest: any = null;
    if (data.hasNoGroup) {
        futureDepartures = await getFutureDepartures();
        existingRequest = await getDepartureRequest(targetPilgrimId, (isPreview || isFamilyPreview) ? undefined : (user?.email || undefined));
    }

    // Calcul du pourcentage de préparation pour l'UI
    const completedTasksCount = data.checklist.filter(item => item.ok).length;
    const completionPercentage = Math.round((completedTasksCount / data.checklist.length) * 100);

    return (
        <div className="min-h-screen">
            {isPreview && (
                <div className="bg-amber-500/15 border-b border-amber-500/20 text-amber-500 text-[10px] font-black uppercase tracking-[0.2em] py-3.5 px-6 text-center flex items-center justify-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                    <span>Aperçu Administrateur : Vous visualisez le tableau de bord de {data.pilgrimName}</span>
                </div>
            )}
            {isFamilyPreview && (
                <div className="bg-emerald-500/10 border-b border-emerald-500/20 text-emerald-500 text-[10px] font-black uppercase tracking-[0.2em] py-3.5 px-6 text-center flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                        <span>Espace Famille : Vous visualisez le dossier de {data.pilgrimName}</span>
                    </div>
                    <Link href="/dashboard" className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 rounded-lg text-[9px] font-black border border-emerald-500/20 uppercase tracking-widest transition-all">
                        Retour à mon dossier
                    </Link>
                </div>
            )}
            <PermissionConsent />
            {/* Header */}
            <nav className="glass px-6 py-4 flex justify-between items-center sticky top-0 z-50 border-emerald-500/5">
                <div className="flex items-center gap-2.5">
                    <Image src="/logo.png" alt="Nusuk Alsalam Logo" width={28} height={28} className="rounded-lg object-contain" />
                    <div className="text-xl font-black tracking-tighter text-main uppercase">
                        Nusuk <span className="text-[#d7b56d]">Alsalam</span>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center font-bold text-emerald-600 dark:text-emerald-400">
                        {data.pilgrimName.charAt(0).toUpperCase()}
                    </div>
                </div>
            </nav>

            <div className="max-w-5xl mx-auto p-6 space-y-8">
                {/* Welcome Section Card matching user request screenshot */}
                <header className="relative overflow-hidden rounded-[2.5rem] border border-amber-500/30 bg-black/40 p-8 md:p-12 text-center shadow-[0_0_50px_rgba(212,175,55,0.05)] transition-all duration-500 hover:shadow-[0_0_60px_rgba(212,175,55,0.15)] hover:border-amber-500/50 [transform-style:preserve-3d] [perspective:1000px] hover:[transform:rotateX(2deg)_translateY(-2px)]">
                    {/* Futuristic tech grid background */}
                    <div className="absolute inset-0 pointer-events-none opacity-[0.07] z-0 bg-[linear-gradient(rgba(212,175,55,0.15)_1px,transparent_1px),linear-gradient(90deg,rgba(212,175,55,0.15)_1px,transparent_1px)] bg-[size:20px_20px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]" />

                    {/* Glowing gold arch shape framing the entire container */}
                    <div className="absolute inset-0 pointer-events-none opacity-60 z-0">
                        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 w-full h-full">
                            <defs>
                                <filter id="glow-gold" x="-20%" y="-20%" width="140%" height="140%">
                                    <feGaussianBlur stdDeviation="1.5" result="blur" />
                                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                                </filter>
                            </defs>
                            {/* Pointed Islamic Arch (Ogive) spanning from bottom-left to bottom-right */}
                            <path d="M 0,100 L 0,40 C 0,15 20,5 50,2 C 80,5 100,15 100,40 L 100,100" stroke="#D4AF37" strokeWidth="1.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" filter="url(#glow-gold)"/>
                            <path d="M 3,100 L 3,42 C 3,18 22,8 50,5 C 78,8 97,18 97,42 L 97,100" stroke="#D4AF37" strokeWidth="0.75" strokeDasharray="3 3" strokeLinecap="round" vectorEffect="non-scaling-stroke" filter="url(#glow-gold)" opacity="0.8"/>
                        </svg>
                    </div>

                    <div className="relative z-10 flex flex-col items-center [transform:translateZ(30px)]">
                        {/* Centered Kaaba logo */}
                        <div className="relative w-24 h-24 mb-4 rounded-3xl overflow-hidden bg-black/50 border-2 border-amber-500/40 flex items-center justify-center p-3 shadow-[0_0_25px_rgba(212,175,55,0.25)] animate-pulse-subtle">
                            {/* Laser scanning line */}
                            <div className="absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent top-0 pointer-events-none animate-bounce" style={{ animationDuration: '4s' }} />
                            <Image 
                                src="/logo.png" 
                                alt="Logo Nusuk Alsalam" 
                                width={80} 
                                height={80} 
                                className="object-contain filter drop-shadow-[0_0_8px_rgba(215,181,109,0.4)]"
                            />
                        </div>


                        {data.hasNoGroup ? (
                            <div className="w-full max-w-lg mx-auto bg-black/45 backdrop-blur-md rounded-2xl border border-emerald-500/20 p-6 mt-2 shadow-[0_0_30px_rgba(16,185,129,0.05)] text-center">
                                <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400/80 mb-2">
                                    Salam, {data.pilgrimName.split(' ')[0]} • Votre accès est approuvé ! 🕋
                                </p>
                                <p className="text-dim text-[11px] font-medium leading-relaxed m-0">
                                    Vous n'êtes pas encore affecté à un groupe de voyage. Vous pouvez formuler un vœu de départ ci-dessous ou demander un devis sur l'un de nos futurs départs.
                                </p>
                            </div>
                        ) : (
                            <div className="w-full max-w-md mx-auto bg-black/55 backdrop-blur-md rounded-2xl border border-emerald-500/20 p-5 mt-2 shadow-[0_0_30px_rgba(16,185,129,0.1)] [transform:translateZ(10px)]">
                                <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400/80 mb-3 text-center">
                                    Salam, {data.pilgrimName.split(' ')[0]} • Départ dans
                                </p>
                                <Countdown departureDateIso={data.departureDateIso || ''} />
                            </div>
                        )}
                    </div>
                </header>

                {/* Feedback Invitation Banner */}
                {feedbackStatus && feedbackStatus.ready && !feedbackStatus.hasSubmitted && (
                    <div className="bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent p-6 rounded-[2rem] border border-emerald-500/20 shadow-md flex flex-col md:flex-row items-center justify-between gap-4 animate-pulse-subtle hover-3d">
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-emerald-500/20 rounded-full border border-emerald-500/30 text-emerald-500">
                                <Compass className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className="font-bold text-main text-base">Votre Omra est terminée, donnez votre avis ! 🕋</h3>
                                <p className="text-dim text-[11px] font-medium leading-relaxed max-w-xl m-0">
                                    Aidez-nous à améliorer l'accompagnement des prochains pèlerins en évaluant vos vols, vos hébergements et le service des guides.
                                </p>
                            </div>
                        </div>
                        <Link href="/dashboard/feedback" className="w-full md:w-auto text-center bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs uppercase tracking-widest px-6 py-4 rounded-2xl shadow-lg shadow-emerald-500/20 transition-all hover:scale-102 btn-3d">
                            Évaluer mon séjour
                        </Link>
                    </div>
                )}

                {/* Visa Availability Banner */}
                {(data as any).visaStatus === 'APPROVED' && (data as any).visaUrl && (
                    <div className="bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent p-6 rounded-[2rem] border border-emerald-500/10 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4 hover-3d">
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-emerald-500/10 rounded-full border border-emerald-500/20 text-emerald-500">
                                <FileText className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className="font-bold text-main text-base">Votre Visa Omra est disponible ! 🕋</h3>
                                <p className="text-dim text-[11px] font-medium leading-relaxed max-w-xl m-0">
                                    Votre visa a été approuvé et émis par les autorités. Vous pouvez le télécharger dès maintenant pour votre voyage.
                                </p>
                            </div>
                        </div>
                        <a 
                            href={(data as any).visaUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="w-full md:w-auto text-center bg-emerald-500 hover:bg-emerald-600 text-white dark:text-[#050605] font-black text-xs uppercase tracking-widest px-6 py-4 rounded-2xl shadow-lg shadow-emerald-500/10 transition-all hover:scale-102 btn-3d"
                        >
                            Télécharger mon Visa
                        </a>
                    </div>
                )}

                {/* Main Status Grid */}
                {data.hasNoGroup ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="md:col-span-2">
                            <DepartureRequestForm futureDepartures={futureDepartures} existingRequest={existingRequest} />
                        </div>
                        <div>
                            {/* Documents Upload Quick access Card */}
                            <div className="glass p-8 rounded-[2.5rem] border-emerald-500/10 relative overflow-hidden group shadow-sm flex flex-col justify-between h-full min-h-[320px]">
                                <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                                    <FileText className="w-24 h-24 text-emerald-500" />
                                </div>
                                <div className="relative z-10 space-y-4">
                                    <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold tracking-[0.2em] px-3 py-1.5 rounded-full border border-emerald-500/10 mb-4 inline-block uppercase">
                                        DOCUMENTS DU VOYAGE
                                    </span>
                                    <h3 className="text-xl font-black text-main uppercase tracking-tighter">Envoyer mes documents</h3>
                                    <p className="text-dim text-[11px] font-medium leading-relaxed">
                                        Téléversez votre passeport, photo d'identité, ou tout autre document de voyage requis pour que notre équipe prépare votre dossier.
                                    </p>
                                </div>
                                <Link href={`/dashboard/documents?pilgrimId=${targetPilgrimId}`} className="w-full text-center bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs uppercase tracking-widest py-4 rounded-2xl shadow-lg transition-all hover:scale-102 mt-6 block">
                                    Gérer mes documents
                                </Link>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Next Flight Card */}
                        <div className="md:col-span-2 glass p-8 rounded-[2.5rem] relative overflow-hidden group border-emerald-500/5 shadow-sm hover-3d">
                            <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                                <Plane className="w-24 h-24 rotate-45 text-emerald-500" />
                            </div>
                            <div className="relative z-10">
                                <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold tracking-[0.2em] px-3 py-1.5 rounded-full border border-emerald-500/10 mb-4 inline-block uppercase">
                                    PROCHAIN VOL
                                </span>
                                <div className="flex flex-col sm:flex-row gap-4 mb-10">
                                    <Link href={`/dashboard/documents?pilgrimId=${targetPilgrimId}`} className="glass py-4 px-8 rounded-2xl font-bold text-[11px] uppercase tracking-widest flex items-center gap-2 hover:bg-emerald-500/10 transition-all text-main shadow-sm">
                                        Mes Documents
                                    </Link>
                                    <DownloadJournalButton groupName={data.groupName || "Groupe Ramadan A"} groupId={data.groupId || "1"} pilgrimName={data.pilgrimName} pilgrimId={targetPilgrimId} />
                                </div>
                                <div className="flex justify-between items-center mb-10">
                                    <div>
                                        <p className="text-4xl font-black text-main uppercase">{data.departureAirport}</p>
                                        <p className="text-dim text-[11px] uppercase tracking-[0.1em] font-semibold">{data.departureCity}</p>
                                    </div>
                                    <div className="flex-1 px-8 flex items-center gap-2">
                                        <div className="h-[2px] flex-1 bg-emerald-500/10 dark:bg-emerald-500/20 relative">
                                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 glass p-2 rounded-full border border-emerald-500/20 shadow-xl">
                                                <Plane className="w-3 h-3 text-emerald-500" />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-4xl font-black text-main uppercase">{data.arrivalAirport}</p>
                                        <p className="text-dim text-[11px] uppercase tracking-[0.1em] font-semibold">{data.arrivalCity}</p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-[11px] font-bold uppercase tracking-widest">
                                    <div className="bg-emerald-500/5 p-5 rounded-2xl border border-emerald-500/10">
                                        <p className="text-dim mb-1 opacity-70">Date de départ</p>
                                        <p className="text-main">{data.departureDate}</p>
                                    </div>
                                    <div className="bg-emerald-500/5 p-5 rounded-2xl border border-emerald-500/10">
                                        <p className="text-dim mb-1 opacity-70">Heure locale</p>
                                        <p className="text-main">{data.departureTime}</p>
                                    </div>
                                    <div className="bg-emerald-500/5 p-5 rounded-2xl border border-emerald-500/10">
                                        <p className="text-dim mb-1 opacity-70">Compagnie</p>
                                        <p className="text-main">{data.carrier}</p>
                                    </div>
                                    <div className="bg-emerald-500/5 p-5 rounded-2xl border border-emerald-500/10">
                                        <p className="text-dim mb-1 opacity-70">Référence (PNR)</p>
                                        <p className="text-main font-mono font-black text-emerald-500">{((data as any).pnr) || '-'}</p>
                                    </div>
                                    <div className="bg-emerald-500/5 p-5 rounded-2xl border border-emerald-500/10 col-span-2 md:col-span-1">
                                        <p className="text-dim mb-1 opacity-70">Bagages Autorisés</p>
                                        <p className="text-emerald-500 font-black normal-case">{(data as any).baggage_policy || "2 x 23kg inclus"}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                        {/* Preparation Checklist */}
                        <ChecklistEditor initialChecklist={data.checklist} pilgrimId={targetPilgrimId} />
                    </div>
                )}

                {/* Suivi des Règlements & Paiements Pèlerins avec Justificatifs */}
                <PaymentManager
                    pilgrimId={targetPilgrimId}
                    pilgrimName={data.pilgrimName}
                    packagePrice={(data as any).packagePrice || 2500}
                    totalPaid={(data as any).totalPaid || 0}
                    totalPending={(data as any).totalPending || 0}
                    remainingBalance={(data as any).remainingBalance !== undefined ? (data as any).remainingBalance : 2500}
                    payments={(data as any).payments || []}
                    isPreview={isPreview}
                />

                {/* TODAY'S TIMELINE & MEETING POINT WIDGETS */}
                {!data.hasNoGroup && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Column 1 & 2: Chronogramme interactif */}
                        <div className="md:col-span-2 glass p-8 rounded-[2.5rem] border-emerald-500/5 shadow-sm space-y-6 hover-3d">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                                    <Calendar className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-main uppercase tracking-tighter">Votre Journée (Jour {data.currentDayOfTrip})</h3>
                                    <p className="text-[11px] text-dim font-medium italic">Planning heure par heure d'aujourd'hui</p>
                                </div>
                            </div>
                            
                            <div className="space-y-4 pt-2">
                                {data.todayActivities && data.todayActivities.length > 0 ? (
                                    data.todayActivities.map((activity: any, idx: number) => {
                                        const typeIcons: any = {
                                            RITUEL: Sparkles,
                                            ZIYARAT: MapPin,
                                            TRANSPORT: Bus,
                                            REPAS: Utensils,
                                            REPOS: Coffee
                                        };
                                        const typeColors: any = {
                                            RITUEL: 'text-amber-500 bg-amber-500/10',
                                            ZIYARAT: 'text-purple-500 bg-purple-500/10',
                                            TRANSPORT: 'text-blue-500 bg-blue-500/10',
                                            REPAS: 'text-emerald-500 bg-emerald-500/10',
                                            REPOS: 'text-dim bg-white/5'
                                        };
                                        const ActivityIcon = typeIcons[activity.type] || Compass;
                                        const col = typeColors[activity.type] || 'text-emerald-500 bg-emerald-500/10';
                                        
                                        return (
                                            <div key={idx} className="flex gap-4 group">
                                                <div className="flex flex-col items-center">
                                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${col.split(' ')[1]} border border-white/5`}>
                                                        <ActivityIcon className={`w-4 h-4 ${col.split(' ')[0]}`} />
                                                    </div>
                                                    {idx !== data.todayActivities.length - 1 && (
                                                        <div className="w-[1px] h-full min-h-[30px] bg-gradient-to-b from-white/10 to-transparent my-1" />
                                                    )}
                                                </div>
                                                <div className="flex-1 pb-4">
                                                    <div className="flex justify-between items-start gap-2">
                                                        <div className="space-y-1">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-[9px] font-black text-amber-500 bg-amber-500/5 border border-amber-500/10 px-1.5 py-0.5 rounded">{activity.time}</span>
                                                                <h4 className="text-sm font-bold text-main uppercase tracking-tight">{activity.title}</h4>
                                                            </div>
                                                            {activity.location && (
                                                                <p className="text-[9px] text-dim font-bold uppercase tracking-wider mt-1 flex items-center gap-1">
                                                                    <MapPin className="w-2.5 h-2.5 text-emerald-500" /> {activity.location}
                                                                </p>
                                                            )}
                                                            <p className="text-xs text-sub leading-relaxed font-light">{activity.description}</p>
                                                        </div>
                                                        <span className={`text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded border border-white/5 ${col.split(' ')[0]} ${col.split(' ')[1]}`}>
                                                            {activity.type}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <p className="text-xs text-dim italic text-center py-6">Aucune activité planifiée pour aujourd'hui.</p>
                                )}
                            </div>
                        </div>

                        {/* Column 3: Point de rassemblement */}
                        <div className="glass p-8 rounded-[2.5rem] border-emerald-500/5 shadow-sm flex flex-col justify-between relative overflow-hidden group hover-3d">
                            <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                                <Navigation className="w-24 h-24 text-amber-500 animate-pulse" />
                            </div>
                            <div className="relative z-10 space-y-4">
                                <span className="bg-amber-500/15 text-amber-500 text-[9px] font-black tracking-[0.2em] px-3 py-1.5 rounded-full border border-amber-500/25 mb-4 inline-block uppercase">
                                    RASSEMBLEMENT DU GROUPE
                                </span>
                                
                                {data.meetingPoint ? (
                                    <div className="space-y-4">
                                        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 animate-bounce">
                                            <Compass className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h4 className="text-lg font-black text-main uppercase tracking-tighter line-clamp-2 leading-tight">
                                                {data.meetingPoint.name}
                                            </h4>
                                            <p className="text-xs text-dim leading-relaxed font-light mt-2">
                                                {data.meetingPoint.description || "Point de rencontre officiel pour les départs en bus et activités groupées."}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-4 py-4">
                                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
                                            <CheckCircle2 className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-main uppercase">Quartier Libre / Repos</h4>
                                            <p className="text-xs text-dim leading-relaxed font-light mt-1">
                                                Aucun rassemblement n'est requis actuellement. Profitez de votre temps libre ou reposez-vous à votre hôtel.
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {data.meetingPoint && (
                                <a 
                                    href={data.meetingPoint.maps_url || `https://maps.google.com/?q=${data.meetingPoint.latitude},${data.meetingPoint.longitude}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full text-center bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs uppercase tracking-widest py-4 rounded-2xl shadow-lg shadow-amber-500/20 transition-all hover:scale-102 flex items-center justify-center gap-2 mt-6"
                                >
                                    <Navigation className="w-4 h-4 fill-current rotate-45" />
                                    Rejoindre le Groupe
                                </a>
                            )}
                        </div>
                    </div>
                )}

                {/* Shop Teaser Banner - Admin Only for Testing */}
                {isAdmin && (
                    <Link 
                        href={`/dashboard/shop?pilgrimId=${targetPilgrimId}`} 
                        className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-6 rounded-[2rem] border border-amber-500/10 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4 hover:bg-amber-500/15 transition-all text-left block hover-3d"
                    >
                        <div className="flex flex-col md:flex-row items-start md:items-center gap-4 text-left">
                            <div className="p-3 bg-amber-500/10 rounded-full border border-amber-500/20 text-amber-500">
                                <ShoppingBag className="w-6 h-6 animate-pulse" />
                            </div>
                            <div>
                                <span className="bg-amber-500/20 text-amber-400 text-[8px] font-black uppercase tracking-[0.2em] px-2 py-0.5 rounded-md border border-amber-500/20 mb-1.5 inline-block">
                                    ÉDITION LIMITÉE & EXCURSIONS (Aperçu Admin)
                                </span>
                                <h3 className="font-bold text-main text-base uppercase">Boutique & Services sur place 🍯 Excursions ⛰️</h3>
                                <p className="text-dim text-[11px] font-medium leading-relaxed max-w-xl m-0 mt-1">
                                    Commandez vos miels rares de Terre Sainte ou réservez vos excursions guidées (Taïf, Djeddah shopping, Uhud couscous, location de chalets à Médine).
                                </p>
                            </div>
                        </div>
                        <span className="w-full md:w-auto text-center bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-500 font-bold text-[10px] uppercase tracking-widest px-6 py-3.5 rounded-2xl whitespace-nowrap mt-4 md:mt-0 inline-block transition-all">
                            Visiter la boutique (Test)
                        </span>
                    </Link>
                )}

                {/* Family Members Section */}
                {(data as any).familyMembers && (data as any).familyMembers.length > 0 && (
                    <section className="space-y-4">
                        <h2 className="text-xl font-black uppercase tracking-tighter flex items-center gap-3 text-main">
                            <Users className="w-6 h-6 text-emerald-500" />
                            Ma Famille / Co-voyageurs ({(data as any).familyMembers.length})
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {(data as any).familyMembers.map((member: any) => (
                                <div key={member.id} className="glass p-6 rounded-3xl border border-white/5 bg-white/[0.01] flex flex-col justify-between">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center font-bold text-emerald-500">
                                            {member.name.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <h4 className="font-bold text-main text-sm line-clamp-1">{member.name}</h4>
                                            <p className="text-[9px] font-bold uppercase tracking-widest text-dim">
                                                {member.is_head ? "Chef de Famille" : "Co-voyageur"}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Checklist summary */}
                                    <div className="space-y-2.5 pt-2 border-t border-white/5">
                                        {[
                                            { label: "Visa", status: member.visa_status, ok: member.visa_ok },
                                            { label: "Paiement", status: member.payment_status, ok: member.payment_ok },
                                            { label: "Enregistrement", status: member.checkin_status, ok: member.checkin_ok }
                                        ].map((item, idx) => (
                                            <div key={idx} className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider">
                                                <span className="text-dim">{item.label}</span>
                                                <span className={`px-2 py-0.5 rounded-md flex items-center gap-1 ${item.ok ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'}`}>
                                                    <span className={`w-1 h-1 rounded-full ${item.ok ? 'bg-emerald-400' : 'bg-amber-500'}`} />
                                                    {item.status}
                                                </span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Action to switch dashboard */}
                                    {isCurrentUserHead && (
                                        <div className="mt-4 pt-3 border-t border-white/5">
                                            {member.id === targetPilgrimId ? (
                                                <span className="w-full text-center block bg-emerald-500/10 text-emerald-500 border border-emerald-500/10 font-bold text-[9px] uppercase tracking-widest py-2.5 rounded-xl">
                                                    Dossier Actif
                                                </span>
                                            ) : (
                                                <Link 
                                                    href={`/dashboard?pilgrimId=${member.id}`}
                                                    className="w-full text-center block bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 border border-emerald-500/20 font-bold text-[9px] uppercase tracking-widest py-2.5 rounded-xl transition-all"
                                                >
                                                    Accéder au dossier
                                                </Link>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Quick Links */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                    {[
                        { icon: Hotel, title: "Hôtels", color: "text-blue-600 dark:text-blue-400", href: "/dashboard/hotels" },
                        { icon: Calendar, title: "Programme", color: "text-purple-600 dark:text-purple-400", href: "/dashboard/program" },
                        { icon: Compass, title: "Rites", color: "text-emerald-600 dark:text-emerald-500", href: "/dashboard/rites" },
                        { icon: Shield, title: "Badge ID", color: "text-amber-500 dark:text-amber-400", href: "/dashboard/badge" },
                        { icon: HelpCircle, title: "Aide", color: "text-blue-600 dark:text-blue-500", href: "/dashboard/help" },
                        { icon: AlertCircle, title: "Urgence", color: "text-red-600 dark:text-red-500", href: "/dashboard/assistance" }
                    ].map((item, i) => {
                        const isDisabled = data.hasNoGroup && ["Hôtels", "Programme", "Badge ID", "Urgence"].includes(item.title);
                        if (isDisabled) {
                            return (
                                <div key={i} className="glass p-6 rounded-[2rem] text-center opacity-40 cursor-not-allowed border-emerald-500/5 shadow-sm" title="Indisponible sans groupe de voyage">
                                    <item.icon className={`w-8 h-8 mx-auto mb-3 text-gray-500`} />
                                    <span className="font-bold text-[10px] uppercase tracking-[0.1em] text-dim block">{item.title}</span>
                                    <span className="text-[8px] text-amber-500/80 font-bold uppercase tracking-widest mt-1 block">Sans Groupe</span>
                                </div>
                            );
                        }
                        return (
                            <Link key={i} href={item.href} className="glass p-6 rounded-[2rem] hover:bg-emerald-500/5 transition-all text-center group border-emerald-500/5 shadow-sm">
                                <item.icon className={`w-8 h-8 mx-auto mb-3 ${item.color.split(' ')[0]} ${item.color.split(' ')[1] || ''} group-hover:scale-110 transition-transform`} />
                                <span className="font-bold text-[10px] uppercase tracking-[0.1em] text-dim group-hover:text-main transition-colors block">{item.title}</span>
                            </Link>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
