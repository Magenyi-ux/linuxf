/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      keyframes: {
        'fade-in': { '0%': { opacity: '0', transform: 'translateY(10px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        'fade-in-up': { '0%': { opacity: '0', transform: 'translateY(20px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        'scale-in': { '0%': { opacity: '0', transform: 'scale(0.95)' }, '100%': { opacity: '1', transform: 'scale(1)' } }
      },
      animation: {
        'fade-in': 'fade-in 0.5s ease-out forwards',
        'fade-in-up': 'fade-in-up 0.5s ease-out forwards',
        'scale-in': 'scale-in 0.3s ease-out forwards'
      },
      fontFamily: { sans: ['Plus Jakarta Sans', 'sans-serif'] },
      colors: {
        brand: { 50: '#F5F6F4', 100: '#EEF2EF', 200: '#DDE5DE', 500: '#6AB995', 600: '#236A4B', 700: '#1A543B', 900: '#202923' },
        primary: { 50: '#EAF5EE', 100: '#D5EBDD', 500: '#6AB995', 600: '#236A4B', 700: '#1A543B', 800: '#15442F', 900: '#103524' },
        accent: { 500: '#202923', 600: '#171D19' }
      }
    }
  },
  plugins: []
};
