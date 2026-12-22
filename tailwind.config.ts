import type { Config } from "tailwindcss";

const config: Config = {
    content: [
        "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
        "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
        "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                display: ['var(--font-italiana)', 'Georgia', 'serif'],
                sans: ['var(--font-lato)', 'system-ui', 'sans-serif'],
                arabic: ['var(--font-amiri)', 'serif'],
            },
            colors: {
                nusuk: {
                    midnight: '#1a1f2e',
                    midnightDeep: '#0a0f1c',
                    midnight2: '#252b3d',
                    gold: '#d7b56d',
                    goldLight: '#f1dca4',
                    goldDeep: '#a8843a',
                    warmWhite: '#fdfbf7',
                    ivory: '#f7f3eb',
                    champagne: '#efe6d6',
                    mist: '#c8c4bc',
                    pewter: '#6b6560',
                    ink: '#2c2825',
                },
                emerald: {
                    50: 'var(--accent-emerald-50, #fdfbf7)',
                    100: 'var(--accent-emerald-100, #efe6d6)',
                    200: 'var(--accent-emerald-200, #f1dca4)',
                    300: 'var(--accent-emerald-300, #e5c985)',
                    400: 'var(--accent-emerald-400, #f1dca4)',
                    500: 'var(--accent-emerald, #d7b56d)',
                    600: 'var(--accent-emerald-600, #c9a24a)',
                    700: 'var(--accent-emerald-700, #a8843a)',
                    800: 'var(--accent-emerald-800, #252b3d)',
                    900: 'var(--accent-emerald-900, #1a1f2e)',
                    950: 'var(--accent-emerald-950, #0a0f1c)',
                }
            },
            backgroundImage: {
                "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
                "gradient-conic":
                    "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
            },
        },
    },
    darkMode: "class",
    plugins: [],
};
export default config;
