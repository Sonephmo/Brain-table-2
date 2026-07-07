import { defineConfig } from 'vite';
import { saveDataPlugin } from './save-data-plugin.mjs';

export default defineConfig({
    base: './',
    logLevel: 'warning',
    plugins: [saveDataPlugin()],
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ['phaser']
                }
            }
        },
        minify: 'terser',
        terserOptions: {
            compress: {
                passes: 2
            },
            mangle: true,
            format: {
                comments: false
            }
        }
    },
    server: {
        port: 8080
    }
});
