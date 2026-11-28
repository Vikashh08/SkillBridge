/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#12203A',
          light: '#1B2E52',
          dark: '#0C1629',
        },
        brand: {
          blue: '#2767B5',
          teal: '#1AA097',
          surface: '#F1F5F9',
        },
      },
    },
  },
  plugins: [],
};
