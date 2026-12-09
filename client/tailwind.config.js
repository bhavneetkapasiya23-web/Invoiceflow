/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        accent: {
          50: 'var(--accent-50)',
          100: 'var(--accent-100)',
          200: 'var(--accent-200)',
          500: 'var(--accent-500)',
          600: 'var(--accent-600)',
          700: 'var(--accent-700)',
          800: 'var(--accent-800)',
        },
        sage: {
          50: 'var(--sage-50)',
          200: 'var(--sage-200)',
          700: 'var(--sage-700)',
        },
        ambermuted: {
          50: 'var(--amber-50)',
          200: 'var(--amber-200)',
          700: 'var(--amber-700)',
        },
        rosemuted: {
          50: 'var(--rose-50)',
          200: 'var(--rose-200)',
          700: 'var(--rose-700)',
        },
      },
      borderRadius: {
        glass: 'var(--radius-lg)',
        'glass-sm': 'var(--radius-md)',
      },
      boxShadow: {
        glass: 'var(--glass-shadow)',
        'glass-elevated': 'var(--glass-shadow-elevated)',
        'glass-inset': 'var(--glass-highlight)',
        paper: 'var(--paper-shadow)',
      },
    },
  },
  plugins: [],
};
