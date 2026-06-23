/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        wobble: {
          // ── Dark navy backgrounds (matching the logo image) ──
          deep: '#060b1e',        // darkest — body/page background
          surface: '#0d1535',     // main surface
          cream: '#0d1535',       // compat alias → same as surface
          card: '#121e48',        // card / panel background
          elevated: '#1a2855',    // elevated cards, modals
          border: '#1e3566',      // subtle borders

          // ── Cyan-to-blue gradient accent (from logo head) ──
          primary: '#00d4c8',     // teal-cyan highlight
          secondary: '#4361ee',   // blue
          accent: '#15b8d4',      // mid accent
          glow: '#00b4d8',        // glow colour

          // ── Text ──
          text: '#e2e8f5',        // primary text (on dark bg)
          muted: '#7a89a8',       // muted / secondary text
          dim: '#3d4d6e',         // very muted

          // ── Status ──
          success: '#10b981',
          warning: '#f59e0b',
          error:   '#f43f5e',

          // ── UI accent palette (habits, moods, emotion tags) ──
          warm:     '#fbbf24',    // amber warm
          sage:     '#34d399',    // green
          lavender: '#818cf8',    // purple
          rose:     '#fb7185',    // pink / rose
          sky:      '#38bdf8',    // sky blue
          peach:    '#fb923c',    // orange (was missing)
          mint:     '#6ee7b7',    // mint green (was missing)
          coral:    '#f87171',    // coral red
        }
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      animation: {
        'wobble':       'wobble 2s ease-in-out infinite',
        'bounce-soft':  'bounceSoft 2s ease-in-out infinite',
        'pulse-soft':   'pulseSoft 3s ease-in-out infinite',
        'sway':         'sway 3s ease-in-out infinite',
        'glow':         'glow 2s ease-in-out infinite',
        'float':        'float 6s ease-in-out infinite',
        'shimmer':      'shimmer 2s linear infinite',
      },
      keyframes: {
        wobble: {
          '0%, 100%': { transform: 'rotate(-3deg) scale(1)' },
          '50%':       { transform: 'rotate(3deg) scale(1.05)' },
        },
        bounceSoft: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%':       { transform: 'translateY(-10px)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1',   transform: 'scale(1)' },
          '50%':       { opacity: '0.8', transform: 'scale(1.02)' },
        },
        sway: {
          '0%, 100%': { transform: 'rotate(-2deg)' },
          '50%':       { transform: 'rotate(2deg)' },
        },
        glow: {
          '0%, 100%': { boxShadow: '0 0 20px rgba(0,212,200,0.2)' },
          '50%':       { boxShadow: '0 0 40px rgba(0,212,200,0.5)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%':       { transform: 'translateY(-6px)' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      backgroundImage: {
        'gradient-wobble':        'linear-gradient(135deg, #00d4c8 0%, #4361ee 100%)',
        'gradient-wobble-subtle': 'linear-gradient(135deg, rgba(0,212,200,0.15) 0%, rgba(67,97,238,0.15) 100%)',
      }
    },
  },
  plugins: [],
}
