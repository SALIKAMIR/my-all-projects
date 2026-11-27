import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--canvas)',
        surface: 'var(--surface)',
        elevated: 'var(--elevated)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        faint: 'var(--faint)',
        line: 'var(--line)',
        'line-strong': 'var(--line-strong)',
        subtle: 'var(--subtle)',
        positive: 'var(--positive)',
        caution: 'var(--caution)',
        critical: 'var(--critical)',
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Instrument Serif', 'Georgia', 'Times New Roman', 'serif'],
      },
      borderRadius: {
        card: '16px',
        field: '10px',
        pill: '999px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 22, 20, 0.04)',
        lift: '0 18px 40px -24px rgba(23, 22, 20, 0.35)',
        pop: '0 24px 60px -28px rgba(23, 22, 20, 0.45)',
      },
      fontSize: {
        label: ['11px', { lineHeight: '14px', letterSpacing: '0.09em' }],
      },
    },
  },
  plugins: [],
} satisfies Config;
