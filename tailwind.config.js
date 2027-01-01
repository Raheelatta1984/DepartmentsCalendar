/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    /*
     * Four-step type scale — the only font sizes in the portal.
     * Every former size (7px print labels, text-xs…2xl, arbitrary
     * text-[10px]…) maps onto one of these four steps:
     *   caption  12px · labels, meta, table headers
     *   body     14px · default text and form controls
     *   title    18px · section and card headings
     *   display  28px · page titles and the numbers that matter first
     * Line-heights sit on the 8-point grid (16 / 24 / 24 / 32px).
     */
    fontSize: {
      caption: ['0.75rem', { lineHeight: '1rem', letterSpacing: '0.01em' }],
      body: ['0.875rem', { lineHeight: '1.5rem' }],
      title: ['1.125rem', { lineHeight: '1.5rem', fontWeight: '600' }],
      display: ['1.75rem', { lineHeight: '2rem', fontWeight: '600', letterSpacing: '-0.02em' }],
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        ink: {
          950: '#070b14',
          900: '#0b1220',
          850: '#0f1829',
          800: '#131f33',
          700: '#1c2c45',
        },
        brand: {
          50: '#eef4ff',
          100: '#dbe6ff',
          200: '#bcd0ff',
          300: '#8eb0ff',
          400: '#5c87fb',
          500: '#3a63f0',
          600: '#2947d6',
          700: '#2339ab',
          800: '#223387',
          900: '#21306b',
        },
      },
      boxShadow: {
        /*
         * Layered shadows for glass surfaces: an inset top highlight that
         * catches the ambient light, a contact shadow, and a soft ambient
         * drop tinted by distance. `panel` backs glass cards, `glass`
         * backs modals/menus/toasts that float above everything else.
         */
        panel:
          'inset 0 1px 0 rgba(255,255,255,0.65), 0 1px 2px rgba(15,23,42,0.05), 0 24px 48px -24px rgba(15,23,42,0.28)',
        glass:
          'inset 0 1px 0 rgba(255,255,255,0.75), 0 2px 4px rgba(15,23,42,0.06), 0 32px 64px -24px rgba(15,23,42,0.38), 0 12px 32px -16px rgba(15,23,42,0.18)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .25s ease-out both',
      },
    },
  },
  plugins: [],
};
