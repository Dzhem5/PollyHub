import { defineConfig } from "vite";

// Plain Vite config for a vanilla JS + Bootstrap single-page app.
// The sandbox preview requires port 8080 and permissive host settings.
export default defineConfig({
  server: {
    host: true,
    port: 8080,
    strictPort: true,
    allowedHosts: true,
  },
  preview: {
    host: true,
    port: 8080,
    strictPort: true,
    allowedHosts: true,
  },
  // appType 'spa' (default) serves index.html for unknown routes so the
  // client-side router can handle deep links like /polls/{id}.
});
