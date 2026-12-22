import RitualGuideContent from './_components/RitualGuideContent';
import { getRitualProgress } from '@/lib/actions/rituals';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronLeft } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function RitualGuidePage() {
    // Fetch user progress on the server
    const initialProgress = await getRitualProgress();

    return (
        <div className="min-h-screen pb-20">
            {/* Header */}
            <nav className="glass px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-0 z-50 border-emerald-500/5">
                <div className="flex items-center gap-4">
                    <Link href="/dashboard" className="text-dim hover:text-emerald-500 transition-colors">
                        <ChevronLeft className="w-6 h-6" />
                    </Link>
                    <div className="flex items-center gap-2.5 text-xl font-black tracking-tighter text-main uppercase">
                        <Image src="/logo.png" alt="Nusuk Alsalam Logo" width={28} height={28} className="rounded-lg object-contain" />
                        Nusuk <span className="text-[#d7b56d]">Alsalam</span>
                    </div>
                </div>
            </nav>

            <div className="max-w-4xl mx-auto p-6 lg:p-12">
                <RitualGuideContent initialProgress={initialProgress} />
            </div>
        </div>
    );
}
