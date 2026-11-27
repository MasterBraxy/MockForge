/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // SaaS modern palette
        brand: {
          purple: '#6C63FF',
          'purple-dark': '#5A52D5',
          'purple-light': '#8B84FF',
          teal: '#2EC4B6',
          'teal-dark': '#24A99D',
          'teal-light': '#4DD9CC',
          navy: '#121826',
          'navy-mid': '#1A2235',
          'navy-light': '#1E2D47',
        },
        exam: {
          bg: '#0D1117',
          surface: '#161D2E',
          card: '#1A2235',
          border: '#252F47',
          accent: '#6C63FF',
          'accent-teal': '#2EC4B6',
          answered: '#2EC4B6',
          notAnswered: '#EF4444',
          markedReview: '#A855F7',
          answeredMarked: '#3B82F6',
          notVisited: '#374151',
          text: '#F8FAFC',
          muted: '#8892A4',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      backgroundImage: {
        'gradient-brand': 'linear-gradient(135deg, #6C63FF 0%, #2EC4B6 100%)',
        'gradient-dark': 'linear-gradient(180deg, #121826 0%, #0D1117 100%)',
        'gradient-card': 'linear-gradient(135deg, #1A2235 0%, #1E2D47 100%)',
        'gradient-purple': 'linear-gradient(135deg, #6C63FF 0%, #8B84FF 100%)',
      },
      boxShadow: {
        'brand-purple': '0 0 32px rgba(108, 99, 255, 0.3)',
        'brand-teal': '0 0 32px rgba(46, 196, 182, 0.25)',
        'glow-purple': '0 0 20px rgba(108, 99, 255, 0.4)',
        'glow-teal': '0 0 20px rgba(46, 196, 182, 0.35)',
        card: '0 4px 24px rgba(0, 0, 0, 0.4)',
        'card-hover': '0 8px 40px rgba(0, 0, 0, 0.5)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'float': 'float 6s ease-in-out infinite',
        'gradient': 'gradient 8s linear infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        gradient: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
    },
  },
  plugins: [],
};
