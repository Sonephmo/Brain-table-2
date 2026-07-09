import { defineConfig, loadEnv } from 'vite';
import { saveDataPlugin } from './save-data-plugin.mjs';
import { userStorePlugin } from './user-store-plugin.mjs';
import { aiTipPlugin } from './ai-tip-plugin.mjs';

// .env.local의 ANTHROPIC_API_KEY 등을 process.env에 올려 서버 전용 플러그인(ai-tip-plugin)에서
// 읽을 수 있게 한다 (VITE_ 접두사가 없는 변수는 클라이언트 번들에는 노출되지 않는다)
Object.assign(process.env, loadEnv('production', process.cwd(), ''));

export default defineConfig({
    base: './',
    logLevel: 'warning',
    plugins: [saveDataPlugin(), userStorePlugin(), aiTipPlugin()],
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
