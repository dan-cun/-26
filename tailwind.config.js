/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      keyframes: {
        flipOutLeft: {
          '0%': { opacity: '1', transform: 'rotateY(0deg)' },
          '100%': { opacity: '0', transform: 'rotateY(-15deg)' },
        },
        flipInLeft: {
          '0%': { opacity: '0', transform: 'rotateY(15deg)' },
          '100%': { opacity: '1', transform: 'rotateY(0deg)' },
        },
        flipInRight: {
          '0%': { opacity: '0', transform: 'rotateY(-15deg)' },
          '100%': { opacity: '1', transform: 'rotateY(0deg)' },
        },
        flipOutRight: {
          '0%': { opacity: '1', transform: 'rotateY(0deg)' },
          '100%': { opacity: '0', transform: 'rotateY(15deg)' },
        },
        floatY: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        bubblePop: {
          '0%': { transform: 'scale(0.3)', opacity: '0' },
          '60%': { transform: 'scale(1.05)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        flipOutLeft: 'flipOutLeft 0.5s ease-in-out forwards',
        flipInLeft: 'flipInLeft 0.5s ease-in-out forwards',
        flipInRight: 'flipInRight 0.5s ease-in-out forwards',
        flipOutRight: 'flipOutRight 0.5s ease-in-out forwards',
        floatY: 'floatY 3s ease-in-out infinite',
        fadeUp: 'fadeUp 0.5s ease-out both',
        bubblePop: 'bubblePop 0.4s ease-out forwards',
      },
    },
  },
  plugins: [],
};
