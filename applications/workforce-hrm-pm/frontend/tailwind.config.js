/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // 60% Primary Light Surface
        surface: {
          canvas: '#F3F4F6', // Main app background / workspace canvas
          card: '#FFFFFF',   // Component surface
          subtle: '#F9FAFB', // Subtle row/input background
        },
        // 30% Charcoal
        charcoal: {
          900: '#111827', // Main text
          800: '#1F2937', // Sidebar & primary navigation
          700: '#374151', // Secondary text & borders
          600: '#4B5563',
          500: '#6B7280', // Secondary supporting text
          400: '#9CA3AF', // Muted text
        },
        // 10% Emerald Green
        emerald: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          500: '#10B981',
          600: '#059669', // Primary action accent
          700: '#047857',
        },
        // Supporting status
        border: {
          DEFAULT: '#E5E7EB',
          subtle: '#F3F4F6',
        },
        danger: '#DC2626',
        warning: '#D97706',
        info: '#2563EB',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px 0 rgba(0, 0, 0, 0.03)',
        dropdown: '0 4px 6px -1px rgba(0, 0, 0, 0.07), 0 2px 4px -1px rgba(0, 0, 0, 0.04)',
      },
    },
  },
  plugins: [],
};
