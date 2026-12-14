/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        cerulean: {
          DEFAULT: "#1E5B84",
          dark: "#154261",
          light: "#EAF2F8",
        },
        emeraldStatus: "#10B981",
        amberStatus: "#F59E0B",
        crimsonStatus: "#EF4444",
      },
    },
  },
  plugins: [],
};
