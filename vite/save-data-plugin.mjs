import fs from 'node:fs';
import path from 'node:path';

/**
 * 브라우저에서 POST /api/save-data 로 보낸 파일들을 프로젝트의 data/ 폴더에 저장한다.
 * (브라우저는 로컬 디렉토리에 직접 쓸 수 없으므로 dev/preview 서버가 대신 써준다 —
 * 키오스크는 항상 npm run dev 또는 npm run preview로 돌므로 현장에서 유효)
 *
 * 요청 형식: { "files": [{ "path": "S_.../interference.csv", "content": "..." }] }
 * path는 data/ 폴더 밖으로 나갈 수 없다.
 */
export function saveDataPlugin() {
    const makeHandler = (rootDir) => (req, res, next) => {
        if (!req.url?.startsWith('/api/save-data') || req.method !== 'POST') return next();

        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
            res.setHeader('Content-Type', 'application/json');
            try {
                const { files } = JSON.parse(body);
                if (!Array.isArray(files)) throw new Error('files 배열이 필요합니다');

                const baseDir = path.resolve(rootDir, 'data');
                const saved = [];
                for (const f of files) {
                    if (typeof f?.path !== 'string' || typeof f?.content !== 'string') {
                        throw new Error('path/content 필드가 필요합니다');
                    }
                    const target = path.resolve(baseDir, f.path);
                    if (target !== baseDir && !target.startsWith(baseDir + path.sep)) {
                        throw new Error(`data/ 밖 경로는 저장할 수 없습니다: ${f.path}`);
                    }
                    fs.mkdirSync(path.dirname(target), { recursive: true });
                    fs.writeFileSync(target, f.content, 'utf8');
                    saved.push(path.relative(rootDir, target));
                }
                res.end(JSON.stringify({ ok: true, saved }));
            } catch (err) {
                res.statusCode = 400;
                res.end(JSON.stringify({ ok: false, error: String(err?.message ?? err) }));
            }
        });
    };

    return {
        name: 'save-data',
        configureServer(server) {
            server.middlewares.use(makeHandler(server.config.root));
        },
        configurePreviewServer(server) {
            server.middlewares.use(makeHandler(server.config.root));
        },
    };
}
