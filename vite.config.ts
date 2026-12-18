import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { demo } from "./scripts/demo.ts";
export default defineConfig(({ command, mode }) => {
  const local = command === "serve" && mode === "demo";
  return {
    cacheDir: local ? "node_modules/.vite-sandbox" : "node_modules/.vite",
    plugins: [react(), tailwindcss(), ...(local ? [demo()] : [])],
    define: { __PRACTICE__: JSON.stringify(local) },
    server: {
      host: "127.0.0.1",
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/.firebaserc",
          "**/*.local",
          "**/docs/private/**",
          "**/functions/.env*",
          "**/private/**",
          "**/*.log",
        ],
      },
    },
  };
});
