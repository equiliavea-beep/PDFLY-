const path = require("path");

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [path.join(__dirname, "index.html"), path.join(__dirname, "src/**/*.{ts,tsx}")],
  theme: {
    extend: {
      colors: {
        /* Style Reference Colors */
        parchment: "#faf5e8",
        pureWhite: "#ffffff",
        frostWhite: "#f8fafc",
        onyx: "#181d26",
        charcoal: "#333840",
        graphite: "#525965",
        steel: "#9297a0",
        silverBorder: "#e0e2e6",
        midnightIndigo: "#040e20",
        cobaltBlue: "#1b61c9",
        sapphire: "#254fad",
        terracotta: "#aa2d00",
        burntSienna: "#912e1f",
        peachGlow: "#fcab79",
        forestInk: "#0a2e0e",
        moss: "#214224",
        petalPink: "#fa91e0",
        marigold: "#fcb42a",
        paleSky: "#c7e5f2",

        /* Existing tokens (kept for compatibility) */
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        link: "hsl(var(--link))",
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
      },
      borderRadius: {
        lg: "10px",
        md: "8px",
        sm: "6px",
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "DM Sans", "system-ui", "sans-serif"],
        display: ["Plus Jakarta Sans", "DM Sans", "system-ui", "sans-serif"],
      },
      maxWidth: {
        page: "1200px",
      },
      boxShadow: {
        none: "none",
        subtle: "rgba(0, 0, 0, 0.32) 0px 0px 1px 0px, rgba(0, 0, 0, 0.08) 0px 0px 2px 0px, rgba(45, 127, 249, 0.28) 0px 1px 3px 0px, rgba(0, 0, 0, 0.06) 0px 0px 0px 0.5px inset",
        lg: "rgba(15, 48, 106, 0.05) 0px 0px 20px 0px",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
      },
      animation: {
        "fade-in": "fade-in 180ms ease-out",
      },
    },
  },
  plugins: [],
};
