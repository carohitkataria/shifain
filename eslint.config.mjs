import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// Next.js 16 ships its lint rules as flat configs, so they are spread in directly.
const config = [
  // .claude/ holds third-party design skills used by AI coding sessions, not app code.
  { ignores: [".next/**", "node_modules/**", "content/**", ".data/**", "next-env.d.ts", ".claude/**"] },
  ...nextVitals,
  ...nextTypescript,
  // New in the Next.js 16 rule set; the existing code predates them. Warnings until it is moved over.
  {
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "@next/next/no-html-link-for-pages": "warn",
    },
  },
];

export default config;
