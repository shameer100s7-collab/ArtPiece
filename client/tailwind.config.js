/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', "Plus Jakarta Sans", "system-ui", "sans-serif"],
      },
      colors: {
        ink: {
          950: "#07060a",
          900: "#0b0a0f",
          850: "#100e15",
          800: "#15131b",
          700: "#1c1923",
          600: "#27242f",
        },
        accent: {
          DEFAULT: "#f0448f",
          hot: "#ff2f8f",
          soft: "#ff7bb5",
          deep: "#b81f68",
        },
      },
      boxShadow: {
        glow: "0 10px 40px -10px rgba(240, 68, 143, 0.55)",
        card: "0 18px 50px -24px rgba(0, 0, 0, 0.9)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        "pulse-ring": {
          "0%": { boxShadow: "0 0 0 0 rgba(240,68,143,0.45)" },
          "70%": { boxShadow: "0 0 0 12px rgba(240,68,143,0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(240,68,143,0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        shimmer: "shimmer 2s linear infinite",
        float: "float 4s ease-in-out infinite",
        "pulse-ring": "pulse-ring 1.8s ease-out infinite",
      },
    },
  },
  plugins: [],
};
