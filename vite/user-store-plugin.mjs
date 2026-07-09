import fs from 'node:fs';
import path from 'node:path';

/**
 * 닉네임+PIN 로그인 + 마지막 플레이 기록을 처리하는 로컬 서버 미들웨어 —
 * save-data-plugin.mjs와 동일한 이유로 존재한다: 브라우저는 로컬 파일을 직접 읽고
 * 쓸 수 없으므로 dev/preview 서버가 대신 처리한다.
 * (키오스크는 항상 npm run dev 또는 npm run preview로 돌므로 현장에서 유효, 오프라인에서도 동작)
 *
 * data/users.json에 { [닉네임]: { pin, participantId, createdAt, lastLoginAt,
 * lastPlayedGame, lastPlayedAt } } 형태로 저장한다. 이 파일이 계정의 유일한 진실
 * 원천이다 — Supabase는 클라이언트가 로그인 성공 후 별도로 시도하는 백그라운드
 * 미러링일 뿐, 이 로컬 판정에는 관여하지 않는다.
 *
 * 요청 형식:
 *   POST /api/login { "nickname": "...", "pin": "1234" }
 *   응답: { ok: true, participantId, isNew, lastPlayedGame, lastPlayedAt } | { ok: false, error }
 *   POST /api/record-play { "nickname": "...", "gameId": "selective" } — 게임 1개 종료 시 호출
 *   응답: { ok: true } | { ok: false, error }
 */
const PIN_PATTERN = /^\d{2,4}$/;
const NICKNAME_MAX = 12;

function randomParticipantId() {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `AC_${rand}`;
}

function readUsers(usersPath) {
    if (!fs.existsSync(usersPath)) return {};
    try { return JSON.parse(fs.readFileSync(usersPath, 'utf8')); } catch { return {}; }
}

export function userStorePlugin() {
    const makeHandler = (rootDir) => (req, res, next) => {
        const usersPath = path.resolve(rootDir, 'data', 'users.json');

        if (req.url === '/api/login' && req.method === 'POST') {
            let body = '';
            req.on('data', (chunk) => { body += chunk; });
            req.on('end', () => {
                res.setHeader('Content-Type', 'application/json');
                try {
                    const { nickname, pin } = JSON.parse(body);
                    const name = typeof nickname === 'string' ? nickname.trim() : '';
                    if (!name || name.length > NICKNAME_MAX || typeof pin !== 'string' || !PIN_PATTERN.test(pin)) {
                        res.statusCode = 400;
                        res.end(JSON.stringify({ ok: false, error: 'INVALID_INPUT' }));
                        return;
                    }

                    fs.mkdirSync(path.dirname(usersPath), { recursive: true });
                    const users = readUsers(usersPath);
                    const now = new Date().toISOString();
                    const existing = users[name];

                    if (existing) {
                        if (existing.pin !== pin) {
                            res.statusCode = 401;
                            res.end(JSON.stringify({ ok: false, error: 'PIN_MISMATCH' }));
                            return;
                        }
                        existing.lastLoginAt = now;
                        fs.writeFileSync(usersPath, JSON.stringify(users, null, 2), 'utf8');
                        res.end(JSON.stringify({
                            ok: true, participantId: existing.participantId, isNew: false,
                            lastPlayedGame: existing.lastPlayedGame ?? null,
                            lastPlayedAt: existing.lastPlayedAt ?? null,
                        }));
                        return;
                    }

                    const participantId = randomParticipantId();
                    users[name] = { pin, participantId, createdAt: now, lastLoginAt: now };
                    fs.writeFileSync(usersPath, JSON.stringify(users, null, 2), 'utf8');
                    res.end(JSON.stringify({ ok: true, participantId, isNew: true, lastPlayedGame: null, lastPlayedAt: null }));
                } catch (err) {
                    res.statusCode = 400;
                    res.end(JSON.stringify({ ok: false, error: String(err?.message ?? err) }));
                }
            });
            return;
        }

        if (req.url === '/api/record-play' && req.method === 'POST') {
            let body = '';
            req.on('data', (chunk) => { body += chunk; });
            req.on('end', () => {
                res.setHeader('Content-Type', 'application/json');
                try {
                    const { nickname, gameId } = JSON.parse(body);
                    const name = typeof nickname === 'string' ? nickname.trim() : '';
                    if (!name || typeof gameId !== 'string') {
                        res.statusCode = 400;
                        res.end(JSON.stringify({ ok: false, error: 'INVALID_INPUT' }));
                        return;
                    }

                    const users = readUsers(usersPath);
                    const existing = users[name];
                    if (!existing) {
                        res.statusCode = 404;
                        res.end(JSON.stringify({ ok: false, error: 'NOT_FOUND' }));
                        return;
                    }
                    existing.lastPlayedGame = gameId;
                    existing.lastPlayedAt = new Date().toISOString();
                    fs.writeFileSync(usersPath, JSON.stringify(users, null, 2), 'utf8');
                    res.end(JSON.stringify({ ok: true }));
                } catch (err) {
                    res.statusCode = 400;
                    res.end(JSON.stringify({ ok: false, error: String(err?.message ?? err) }));
                }
            });
            return;
        }

        next();
    };

    return {
        name: 'user-store',
        configureServer(server) {
            server.middlewares.use(makeHandler(server.config.root));
        },
        configurePreviewServer(server) {
            server.middlewares.use(makeHandler(server.config.root));
        },
    };
}
