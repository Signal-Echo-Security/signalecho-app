import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const communityProxy = process.env.SIGNAL_ECHO_DEV_API_ORIGIN;

export default defineConfig({
  cacheDir: ".vite",
  plugins: [tailwindcss()],
  server: {
    host: "127.0.0.1", port: 1420, strictPort: true,
    proxy: communityProxy ? { "/v1/community": communityProxy } : undefined,
  },
});
