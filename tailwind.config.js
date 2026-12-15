/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Twinkle-inspired Midnight Slate + Champagne Bronze + Mist Steel palette
        brand: {
          purple: '#D2AA85',
          'purple-dark': '#B58863',
          'purple-light': '#E8CCB0',
          teal: '#9AA8AA',
          'teal-dark': '#465667',
          'teal-light': '#C0CCCE',
          navy: '#151B25',
          'navy-mid': '#1F2735',
          'navy-light': '#2C3748',
          bronze: '#C89B74',
          sand: '#E5C4A6',
          stone: '#9AA8AA',
          slate: '#3E4E62',
          abyss: '#19202B',
          charcoal: '#161C24',
        },
        exam: {
          bg: '#19202B',
          surface: '#222B38',
          card: '#2A3544',
          border: '#3E4E62',
          accent: '#D2AA85',
          'accent-teal': '#9AA8AA',
          answered: '#3E9E7F',
          notAnswered: '#C96863',
          markedReview: '#D2AA85',
          answeredMarked: '#9AA8AA',
          notVisited: '#3E4E62',
          text: '#EDF1F5',
          muted: '#9AA8AA',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      backgroundImage: {
        'gradient-canvas': 'linear-gradient(125deg, #10232A 0%, #182731 40%, #243642 74%, #334552 100%)',
        'gradient-hero': 'linear-gradient(118deg, #10232A 0%, #1B2D37 46%, #2C3F4B 82%, #3D4D55 100%)',
        'gradient-brand': 'linear-gradient(135deg, #E8CCB0 0%, #C5956B 52%, #3D4D55 100%)',
        'gradient-dark': 'linear-gradient(180deg, #1D2D37 0%, #10232A 100%)',
        'gradient-card': 'linear-gradient(145deg, rgba(46, 62, 74, 0.85) 0%, rgba(25, 39, 48, 0.94) 55%, rgba(16, 35, 42, 0.98) 100%)',
        'gradient-card-warm': 'linear-gradient(120deg, #16262F 0%, #253642 58%, rgba(210, 170, 133, 0.24) 100%)',
        'gradient-purple': 'linear-gradient(135deg, #F0D5BC 0%, #D2AA85 52%, #B58863 100%)',
      },
      boxShadow: {
        'brand-purple': '0 10px 30px -6px rgba(210, 170, 133, 0.25)',
        'brand-teal': '0 10px 30px -6px rgba(70, 86, 103, 0.45)',
        'glow-purple': '0 6px 20px -4px rgba(210, 170, 133, 0.28)',
        'glow-teal': '0 6px 20px -4px rgba(154, 168, 170, 0.22)',
        card: '0 10px 30px -5px rgba(8, 12, 18, 0.55)',
        'card-hover': '0 16px 40px -6px rgba(6, 10, 16, 0.68)',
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
