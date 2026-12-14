import type { Config } from "tailwindcss";

/**
 * קובץ ההגדרה היחיד של Tailwind.
 *
 * חשוב: היו שני קבצים — tailwind.config.js ו-tailwind.config.ts — ו-Tailwind
 * טוען את ה-js קודם, כך שהשני לא היה בתוקף ואנימציות שהוגדרו בו לא עבדו.
 * כאן מאוחדים שניהם, והקובץ עם סיומת .ts נשאר היחיד.
 */
const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    // גם lib: שם מוגדרת לשון העיצוב של ההתראות, ובלעדיו המחלקות
    // שהן מכילות לא נכנסות ל-CSS (תגים היו יוצאים לבנים על לבן)
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // פלטת הנייבי של המערכת
        slate: {
          50: "#f8fafc",
          100: "#f1f5f9",
          200: "#e2e8f0",
          300: "#cbd5e1",
          400: "#94a3b8",
          500: "#64748b",
          600: "#475569",
          700: "#334155",
          800: "#1e293b",
          900: "#0f172a",
        },
      },
      fontFamily: {
        sans: ['var(--font-heebo)', 'system-ui', 'sans-serif'],
      },
      animation: {
        "in": "in 0.2s ease-out",
        "zoom-in": "zoom-in 0.2s ease-out",
      },
      keyframes: {
        in: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "zoom-in": {
          "0%": { transform: "scale(0.95)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
      },
    },
  },
  plugins: [require("@tailwindcss/forms")],
};

export default config;
