/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Primary Blue — #0075A9
        brand: {
          50:  '#e6f3f9',
          100: '#b3daec',
          200: '#80c1df',
          300: '#4da8d2',
          400: '#268fc5',
          500: '#0075A9',
          600: '#006593',
          700: '#00547a',
          800: '#004462',
          900: '#003349',
        },
        // Dark Navy — #19213D
        dark: {
          50:  '#eef0f5',
          100: '#cdd1de',
          200: '#acb2c7',
          300: '#8b93b0',
          400: '#6a7499',
          500: '#495582',
          600: '#3a4469',
          700: '#2b3350',
          800: '#1f2741',
          900: '#19213D',
        },
        // Sunset Gold — #E69C24
        gold: {
          50:  '#fdf5e6',
          100: '#fae4b3',
          200: '#f7d380',
          300: '#f4c24d',
          400: '#f1b126',
          500: '#E69C24',
          600: '#cc8a1f',
          700: '#b3791b',
          800: '#996816',
          900: '#7f5711',
        },
        // Tropical Mint — #2FD3A0
        mint: {
          50:  '#e9fbf5',
          100: '#bdf4e1',
          200: '#91edcd',
          300: '#65e6b9',
          400: '#47dca9',
          500: '#2FD3A0',
          600: '#27bb8d',
          700: '#1fa37a',
          800: '#178b67',
          900: '#0f7354',
        },
        // Lavender Mist — #AE60A7
        lavender: {
          50:  '#f7eef6',
          100: '#e8cce6',
          200: '#d9aad6',
          300: '#ca88c6',
          400: '#bb6ab6',
          500: '#AE60A7',
          600: '#9a5395',
          700: '#864683',
          800: '#723971',
          900: '#5e2c5f',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Montserrat', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
