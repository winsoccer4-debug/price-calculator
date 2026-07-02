import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'IBM Plex Sans Thai'", "system-ui", "sans-serif"],
        num: ["'Space Grotesk'", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
