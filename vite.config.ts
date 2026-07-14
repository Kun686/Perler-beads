import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "node",
    include: ["src/tests/**/*.test.{ts,tsx}"],
    css: {
      include: [/src\/app\/App\.css(?:$|\?)/]
    }
  }
});
