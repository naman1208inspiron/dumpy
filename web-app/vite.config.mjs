import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const here = path.dirname(fileURLToPath(import.meta.url)), phone = path.join(here, '..', 'phone-app', 'web').replaceAll('\\', '/'), own = path.join(here, 'web', 'native.js');
// The grid and the photo viewer are the phone app's. Their other side is a browser here instead of Android.
const other = { name: 'browser-instead-of-android', enforce: 'pre', resolveId: (id, from) => id === './native.js' && from?.replaceAll('\\', '/').startsWith(phone) ? own : null };
export default defineConfig({ root: path.join(here, 'web'), base: './', plugins: [other, react()], build: { outDir: '../dist', emptyOutDir: true, target: 'safari16.4', chunkSizeWarningLimit: 900 } });
