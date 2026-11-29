import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@apollo") || id.includes("graphql")) return "apollo";
          if (id.includes("@phosphor-icons")) return "icons";
          if (id.includes("react") || id.includes("@remix-run")) return "react";
          return "vendor";
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.ts",
    exclude: ["node_modules", "dist", ".idea", ".git", ".cache", "e2e/**"],
  },
});
