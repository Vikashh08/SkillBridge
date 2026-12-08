/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
      },
      colors: {
        navy: {
          DEFAULT: '#10243A',
          light: '#193554',
          dark: '#0A1828',
        },
        brand: {
          primary: '#10243A',
          teal: '#176B87',
          accent: '#16A6A1',
          surface: '#F4F7FA',
        },
      },
    },
  },
  plugins: [],
};
