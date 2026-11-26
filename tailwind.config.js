/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        exam: {
          bg: '#0f0f13',
          surface: '#1a1a24',
          card: '#22222e',
          border: '#2e2e3e',
          accent: '#6366f1', // indigo-500
          answered: '#22c55e',
          notAnswered: '#ef4444',
          markedReview: '#a855f7',
          answeredMarked: '#3b82f6',
          notVisited: '#6b7280',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
