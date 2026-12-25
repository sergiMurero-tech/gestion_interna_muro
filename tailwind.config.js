/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['"Archivo Variable"', 'system-ui', 'sans-serif'] },
      colors: {
        // Identidad Muro CF (escudo: senyera roja/oro sobre blanco, corona dorada).
        muro: { DEFAULT: '#D81E26', dark: '#A4161A', light: '#E84C52' },
        gold: { DEFAULT: '#F2A900', dark: '#DB9800', light: '#FFC93C' },
        /** Oro legible como texto en los dos temas. */
        accent: 'rgb(var(--accent) / <alpha-value>)',
        // Neutros con un punto cálido para que convivan con el oro y el rojo.
        zinc: {
          50: '#f8f8f6', 100: '#f0f0ed', 200: '#e3e2de', 300: '#cccac4', 400: '#a3a099', 500: '#74716a',
          600: '#55524c', 700: '#3e3c37', 800: '#2b2a27', 900: '#1c1b19', 950: '#121110',
        },
      },
      boxShadow: { pop: '0 12px 32px -8px rgb(18 17 16 / .28), 0 2px 6px rgb(18 17 16 / .08)' },
    },
  },
  plugins: [],
}
