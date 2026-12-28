import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// The phone's screens share the globe, the story viewer and the look with the laptop app in src/ui.
export default defineConfig({ root: 'phone-app/web', base: './', plugins: [react()], build: { outDir: '../build/web', emptyOutDir: true, target: 'chrome85', chunkSizeWarningLimit: 900 } });
