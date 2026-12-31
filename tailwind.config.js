/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Barlow Condensed"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        ink: '#1f2022',
        paper: {
          DEFAULT: '#f3ede0',
          soft: '#faf6ec',
          warm: '#e7decb',
          tab: '#e3d8c1',
        },
        hub: '#262925',
        felt: {
          DEFAULT: '#1e3a34',
          deep: '#172e29',
        },
        vermilion: '#c83e2b',
        terracotta: '#c96a42',
        mustard: '#d9a441',
        brass: '#c58b2a',
        walnut: '#5c3d28',
        signal: {
          teal: '#2b5b6c',
          sky: '#3f7e7d',
          sage: '#7ea172',
        },
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'wiggle': 'wiggle 0.5s ease-in-out infinite',
        'fade-in': 'fadeIn 0.25s ease-out',
      },
      keyframes: {
        wiggle: {
          '0%, 100%': { transform: 'rotate(-3deg)' },
          '50%': { transform: 'rotate(3deg)' },
        },
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
}
