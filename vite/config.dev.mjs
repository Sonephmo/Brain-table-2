import { defineConfig } from 'vite';
import { saveDataPlugin } from './save-data-plugin.mjs';

export default defineConfig({
    base: './',
    plugins: [saveDataPlugin()],
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ['phaser']
                }
            }
        },
    },
    server: {
        port: 8080
    }
});
