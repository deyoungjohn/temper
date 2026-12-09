import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
      colors: {
        bg: "var(--bg)",
        "bg-soft": "var(--bg-soft)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        "surface-dark": "var(--surface-dark)",
        "surface-dark-elevated": "var(--surface-dark-elevated)",
        fg: "var(--text)",
        muted: "var(--muted)",
        "muted-soft": "var(--muted-soft)",
        line: "var(--border)",
        "line-soft": "var(--border-soft)",
        accent: "var(--accent)",
        "accent-hover": "var(--accent-hover)",
        "accent-ink": "var(--accent-ink)",
        "accent-text": "var(--accent-text)",
        link: "var(--link)",
        "link-secondary": "var(--link-secondary)",
        "link-bright": "var(--link-bright)",
        success: "var(--success)",
        "success-bg": "var(--success-bg)",
        warn: "var(--warn)",
        "warn-bg": "var(--warn-bg)",
        preview: "var(--preview)",
        "preview-bg": "var(--preview-bg)",
        danger: "var(--danger)",
        "danger-bg": "var(--danger-bg)",
        info: "var(--info)",
        "info-bg": "var(--info-bg)",
        scrim: "var(--scrim)",
      },
      borderRadius: {
        control: "var(--control-radius)",
        card: "var(--card-radius)",
      },
      boxShadow: {
        card: "var(--card-shadow)",
      },
      keyframes: {
        "page-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "row-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
      animation: {
        "page-in": "page-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "row-in": "row-in 220ms ease-out both",
        "fade-in": "fade-in 220ms ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
