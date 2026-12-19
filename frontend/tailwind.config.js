/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#142D50',
        academic: '#2563EB',
        indigoAccent: '#4F46E5',
        tealAccent: '#0D9488',
        lightBlueBg: '#EFF6FF',
        pageBg: '#F5F7FB',
        cardBg: '#FFFFFF',
        ink: '#172033',
        muted: '#64748B',
        borderSoft: '#E2E8F0',
      },
      fontFamily: {
        sans: ['Inter', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
      },
    },
  },
  plugins: [],
};
