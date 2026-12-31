/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f4ff',
          100: '#e0eaff',
          200: '#c7d7fe',
          300: '#a4bcfd',
          400: '#7d9bfb',
          500: '#5c78f7',
          600: '#4357ec',
          700: '#3442d9',
          800: '#2d37af',
          900: '#29328a',
          950: '#1a1f55',
        },
        spectrum: {
          blue: '#38bdf8',
          teal: '#2dd4bf',
          yellow: '#facc15',
          orange: '#fb923c',
          red: '#f87171',
          purple: '#c084fc',
        }
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'wiggle': 'wiggle 0.5s ease-in-out infinite',
      },
      keyframes: {
        wiggle: {
          '0%, 100%': { transform: 'rotate(-3deg)' },
          '50%': { transform: 'rotate(3deg)' },
        }
      }
    },
  },
  plugins: [],
}
