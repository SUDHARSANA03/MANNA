/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        charcoal: {
          950: "#12151B",
          900: "#1B1F27",
          800: "#262B36",
          700: "#373E4D",
          600: "#525A6B",
          500: "#6F7889",
        },
        gold: {
          50: "#FBF8F1",
          100: "#F5EDD8",
          200: "#E8D5A7",
          300: "#D7B66E",
          400: "#C5973B",
          500: "#A87C24",
          600: "#8A6218",
          700: "#6B4B12",
        },
        ivory: {
          50: "#FCFBF8",
          100: "#F7F4EC",
          200: "#EDE7D9",
        },
      },
      fontFamily: {
        sans: ['"Inter"', '"Segoe UI"', "system-ui", "sans-serif"],
        serif: ['"Georgia"', '"Times New Roman"', "serif"],
        mono: ['"JetBrains Mono"', '"Consolas"', "monospace"],
      },
    },
  },
  plugins: [],
};

