import { defineConfig } from 'vite';

export default defineConfig({
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:3000',
                changeOrigin: true
            },
            '/vendor': {
                target: 'http://127.0.0.1:3000',
                changeOrigin: true
            }
        }
    },
    worker: {
        format: 'es'
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        manifest: 'manifest.json'
    }
});