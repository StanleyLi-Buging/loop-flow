module.exports = {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/renderer/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        loop: {
          bg: 'var(--loop-bg)',
          sidebar: 'var(--loop-sidebar)',
          panel: 'var(--loop-panel)',
          border: 'var(--loop-border)',
          primary: '#2563eb',
          'primary-hover': '#1d4ed8',
          text: 'var(--loop-text)',
          'text-secondary': 'var(--loop-text-secondary)',
          success: '#10b981',
          warning: '#f59e0b',
          danger: '#ef4444',
          info: '#3b82f6',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'flow': 'flow 1s linear infinite',
      },
      keyframes: {
        flow: {
          '0%': { strokeDashoffset: '20' },
          '100%': { strokeDashoffset: '0' },
        }
      }
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
}
