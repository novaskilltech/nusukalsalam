'use client';

import { useState, useEffect } from 'react';
import { Sun, Moon, ArrowLeft } from 'lucide-react';
import { useRouter, usePathname } from 'next/navigation';

export default function ThemeSwitcher() {
    const [theme, setTheme] = useState<'light' | 'dark'>('dark');
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        const saved = localStorage.getItem('nusuk-theme-v1') || 'theme-nusuk-midnight';
        const initialTheme = saved === 'theme-nusuk-ivory' ? 'light' : 'dark';
        setTheme(initialTheme);
        document.documentElement.setAttribute('data-theme', saved);
        if (initialTheme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    }, []);

    const toggleTheme = () => {
        const newTheme = theme === 'light' ? 'dark' : 'light';
        const dataTheme = newTheme === 'light' ? 'theme-nusuk-ivory' : 'theme-nusuk-midnight';
        setTheme(newTheme);
        localStorage.setItem('nusuk-theme-v1', dataTheme);
        document.documentElement.setAttribute('data-theme', dataTheme);

        if (newTheme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    };

    const handleBack = () => {
        if (pathname === '/' || pathname === '/dashboard' || pathname === '/backoffice') {
            return;
        }
        router.back();
    };

    return (
        <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-3">
            {pathname !== '/' && (
                <button
                    onClick={handleBack}
                    className="w-12 h-12 rounded-full glass flex items-center justify-center hover:scale-110 active:scale-95 transition-all text-main border-[#d7b56d]/30 shadow-2xl group"
                    title="Retour"
                    aria-label="Retour"
                >
                    <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                </button>
            )}

            <button
                onClick={toggleTheme}
                className="w-12 h-12 rounded-full glass flex items-center justify-center hover:scale-110 active:scale-95 transition-all text-[#d7b56d] border-[#d7b56d]/30 shadow-2xl"
                title={theme === 'light' ? 'Passer en mode Midnight & Or' : 'Passer en mode Ivoire & Or'}
                aria-label={theme === 'light' ? 'Passer en mode Midnight & Or' : 'Passer en mode Ivoire & Or'}
            >
                {theme === 'light' ? (
                    <Moon className="w-5 h-5" />
                ) : (
                    <Sun className="w-5 h-5" />
                )}
            </button>
        </div>
    );
}
