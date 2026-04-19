/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 500: '#7c3aed', 600: '#6d28d9', 700: '#5b21b6' },
        live: '#ef4444',
        dark: { 900: '#0f0f0f', 800: '#1a1a1a', 700: '#252525', 600: '#333' }
      }
    }
  },
  plugins: []
};
