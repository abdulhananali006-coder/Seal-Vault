/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Cool slate/zinc technical console palette (with cobalt/teal/amber accents)
        ivory: "#F1F5F9",
        paper: "#FFFFFF",
        graphite: "#0F172A",
        muted: "#64748B",
        line: "#E2E8F0",
        indigo: {
          DEFAULT: "#1D4ED8",
          600: "#1E40AF",
          700: "#1E3A8A",
          50: "#EFF6FF",
        },
        cobalt: {
          DEFAULT: "#1D4ED8",
          600: "#1E40AF",
          700: "#1E3A8A",
          50: "#EFF6FF",
        },
        lavender: "#DBEAFE",
        emerald: {
          DEFAULT: "#0D9488",
          soft: "#CCFBF1",
        },
        teal: {
          DEFAULT: "#0D9488",
          soft: "#CCFBF1",
        },
        amber: {
          DEFAULT: "#D97706",
          soft: "#FEF3C7",
        },
        garnet: {
          DEFAULT: "#DC2626",
          soft: "#FEE2E2",
        },
      },
      fontFamily: {
        sans: [
          "IBM Plex Sans",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "sans-serif",
        ],
        display: ["Plus Jakarta Sans", "IBM Plex Sans", "ui-sans-serif", "sans-serif"],
        mono: [
          "IBM Plex Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      fontSize: {
        display: ["3.25rem", { lineHeight: "1.04", letterSpacing: "-0.02em" }],
        hero: ["2.5rem", { lineHeight: "1.08", letterSpacing: "-0.02em" }],
      },
      borderRadius: {
        lg: "0.625rem",
        xl: "0.875rem",
        "2xl": "1.125rem",
        "3xl": "1.5rem",
      },
      boxShadow: {
        subtle: "0 1px 2px rgba(15,23,42,0.05), 0 1px 1px rgba(15,23,42,0.03)",
        card: "0 1px 3px rgba(15,23,42,0.05), 0 8px 24px -16px rgba(15,23,42,0.14)",
        lift: "0 2px 8px rgba(15,23,42,0.08), 0 16px 40px -20px rgba(15,23,42,0.22)",
        pop: "0 12px 40px -12px rgba(15,23,42,0.3)",
        ring: "0 0 0 4px rgba(29,78,216,0.14)",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in-fast": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.98)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "slide-in-right": {
          "0%": { opacity: "0", transform: "translateX(16px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.35s cubic-bezier(0.22,1,0.36,1)",
        "fade-in-fast": "fade-in-fast 0.2s ease-out",
        "scale-in": "scale-in 0.18s cubic-bezier(0.22,1,0.36,1)",
        "slide-in-right": "slide-in-right 0.3s cubic-bezier(0.22,1,0.36,1)",
        blink: "blink 1s step-end infinite",
      },
    },
  },
  plugins: [],
};
