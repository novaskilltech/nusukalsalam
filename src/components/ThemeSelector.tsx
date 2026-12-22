'use client';

import { useState, useEffect } from 'react';
import { Palette, Check } from 'lucide-react';

const THEMES = [
  { id: 'theme-nusuk-midnight', name: 'Midnight & Or', bg: '#1a1f2e', accent: '#d7b56d', label: 'Nusuk Midnight & Or (Défaut)' },
  { id: 'theme-nusuk-ivory', name: 'Ivoire & Or', bg: '#f7f3eb', accent: '#a8843a', label: 'Nusuk Ivoire & Or (Clair)' },
];

export default function ThemeSelector() {
  const [activeTheme, setActiveTheme] = useState('theme-nusuk-midnight');

  useEffect(() => {
    const savedTheme = localStorage.getItem('nusuk-theme-v1') || 'theme-nusuk-midnight';
    setActiveTheme(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);
  }, []);

  const selectTheme = (themeId: string) => {
    setActiveTheme(themeId);
    localStorage.setItem('nusuk-theme-v1', themeId);
    document.documentElement.setAttribute('data-theme', themeId);
    window.dispatchEvent(new Event('themeChanged'));
  };

  return (
    <div className="glass p-2.5 rounded-full border-[#d7b56d]/35 flex items-center gap-2.5 shadow-xl backdrop-blur-md">
      <div className="flex items-center gap-1.5 text-dim text-[10px] font-bold uppercase tracking-widest pl-2 border-r border-white/10 pr-2.5">
        <Palette className="w-3.5 h-3.5 text-[#d7b56d]" />
        <span className="hidden sm:inline">Ambiance</span>
      </div>
      <div className="flex gap-2">
        {THEMES.map((t) => (
          <button
            key={t.id}
            onClick={() => selectTheme(t.id)}
            style={{ backgroundColor: t.bg }}
            className={`w-6 h-6 rounded-full border relative flex items-center justify-center transition-all duration-200 hover:scale-110 ${
              activeTheme === t.id ? 'border-[#d7b56d] ring-2 ring-[#d7b56d]/40' : 'border-white/25'
            }`}
            title={t.label}
            aria-label={t.label}
          >
            <span
              style={{ backgroundColor: t.accent }}
              className="w-2 h-2 rounded-full absolute -bottom-0.5 -right-0.5 border border-[#1a1f2e]"
            />
            {activeTheme === t.id && (
              <Check className={`w-3 h-3 ${t.id === 'theme-nusuk-ivory' ? 'text-[#1a1f2e]' : 'text-[#fdfbf7]'}`} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
