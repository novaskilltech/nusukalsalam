'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sparkles, MessageSquare, ArrowRight, X } from 'lucide-react';
import { getAgencyContactWhatsAppUrl } from '@/lib/utils/phone';

export default function FlashInfoBanner() {
    const [isDismissed, setIsDismissed] = useState(false);
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
        const storedDismissed = sessionStorage.getItem('nusuk-announcement-dismissed');
        if (storedDismissed === 'true') {
            setIsDismissed(true);
        }
    }, []);

    const handleDismiss = () => {
        setIsDismissed(true);
        sessionStorage.setItem('nusuk-announcement-dismissed', 'true');
    };

    if (!isMounted || isDismissed) return null;

    return (
        <aside
            aria-label="Offre Omra et Départs Lyon & Paris"
            className="relative z-50 w-full bg-[#0a0f1c] border-b border-[#d7b56d]/30 text-[#fdfbf7]"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#d7b56d]/15 border border-[#d7b56d]/40 text-[#d7b56d] text-[10px] font-bold tracking-widest uppercase shrink-0">
                        <Sparkles className="w-3 h-3" />
                        OMRA &amp; HAJJ
                    </span>
                    <p className="text-[#efe6d6] truncate sm:whitespace-normal">
                        Départs <strong className="text-[#fdfbf7]">Lyon &amp; Paris en vol direct</strong> · Formules Omra dès{' '}
                        <strong className="text-[#d7b56d]">999 €</strong> · Accompagnement familial depuis Saint-Fons
                    </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
                    <Link
                        href="/#contact"
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#d7b56d] hover:bg-[#f1dca4] text-[#1a1f2e] text-[11px] font-bold transition-colors"
                    >
                        <span>Demander un devis</span>
                        <ArrowRight className="w-3 h-3" />
                    </Link>

                    <a
                        href={getAgencyContactWhatsAppUrl('Omra & Départs Lyon / Paris')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#25d366]/15 hover:bg-[#25d366]/25 border border-[#25d366]/40 text-[#fdfbf7] text-[11px] font-semibold transition-colors"
                    >
                        <MessageSquare className="w-3 h-3 text-[#25d366]" />
                        <span>WhatsApp</span>
                    </a>

                    <button
                        type="button"
                        onClick={handleDismiss}
                        aria-label="Fermer le bandeau d'information"
                        className="p-1 text-[#c8c4bc] hover:text-[#fdfbf7] transition-colors"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>
        </aside>
    );
}
