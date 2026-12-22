import { ShieldCheck, Clock, ArrowLeft, Lock } from 'lucide-react';
import Link from 'next/link';

export default function MFASetupPage() {
    return (
        <div className="max-w-2xl mx-auto py-12 px-6">
            <div className="text-center mb-10">
                <div className="w-20 h-20 bg-amber-500/10 rounded-[2rem] flex items-center justify-center mx-auto mb-6 border border-amber-500/20">
                    <ShieldCheck className="w-10 h-10 text-amber-500" />
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[10px] font-black uppercase tracking-widest mb-4">
                    <Clock className="w-3.5 h-3.5" />
                    Bientôt disponible
                </div>
                <h1 className="text-3xl font-black uppercase tracking-tighter text-main">
                    Double Authentification <span className="text-emerald-500">TOTP</span>
                </h1>
                <p className="text-dim mt-2 text-xs font-medium leading-relaxed max-w-lg mx-auto">
                    L&apos;enrôlement MFA TOTP (RFC 6238 via Google Authenticator / Microsoft Authenticator) est prévu dans un prochain lot et n&apos;est pas encore activé sur cette instance.
                </p>
            </div>

            <div className="glass p-8 md:p-10 rounded-[2.5rem] border border-emerald-500/10 space-y-6">
                <div className="flex items-start gap-4 p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/15">
                    <Lock className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="space-y-2 text-xs text-sub leading-relaxed">
                        <p className="font-black uppercase tracking-wider text-main">
                            Protection actuellement active
                        </p>
                        <ul className="list-disc list-inside space-y-1">
                            <li>Mot de passe administrateur stocké exclusivement côté serveur (variable d&apos;environnement).</li>
                            <li>Comparaison en temps constant (protection anti-timing attack).</li>
                            <li>Cookie de session <code>HttpOnly</code>, <code>SameSite=Lax</code>, <code>Secure</code> validé cryptographiquement dans le middleware Edge.</li>
                            <li>Limitation des tentatives échouées (3 essais max avant blocage temporaire).</li>
                        </ul>
                    </div>
                </div>

                <div className="flex justify-center pt-2">
                    <Link
                        href="/backoffice/settings"
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest transition-all"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Retour aux paramètres
                    </Link>
                </div>
            </div>
        </div>
    );
}
