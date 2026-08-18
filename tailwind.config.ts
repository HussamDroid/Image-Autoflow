import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        graphite: {
          DEFAULT: "#1C1B1A",
          soft: "#26241F",
          line: "#3A362E",
        },
        paper: "#F4EFE4",
        amber: {
          DEFAULT: "#E8A33D",
          dim: "#B87F2E",
        },
        teal: {
          DEFAULT: "#3E7C7C",
          dim: "#2C5A5A",
        },
        rust: "#C4522E",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      backgroundImage: {
        grain: "url('/grain.svg')",
      },
    },
  },
  plugins: [],
};

export default config;
