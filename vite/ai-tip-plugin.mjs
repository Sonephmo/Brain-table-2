import Anthropic from '@anthropic-ai/sdk';

/**
 * 최종 리포트 카드의 "AI의 Tip:" 문구를 생성하는 로컬 서버 미들웨어 —
 * 브라우저에서 직접 Anthropic API를 호출하면 API 키가 클라이언트 번들에 노출되므로,
 * user-store-plugin.mjs / save-data-plugin.mjs와 동일한 이유로 서버가 대신 호출한다.
 * API 키는 .env.local의 ANTHROPIC_API_KEY (서버 전용, VITE_ 접두사 없음 — 클라이언트에 노출 안 됨)에서 읽는다.
 *
 * 요청 형식:
 *   POST /api/ai-tip { "typeName": "...", "body": "...", "scores": { "selective": 0-100, "inhibition": 0-100, "interference": 0-100 } }
 *   응답: { ok: true, tip: "한 줄 문구" } | { ok: false, error }
 */
export function aiTipPlugin() {
    const makeHandler = () => {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        const client = apiKey ? new Anthropic({ apiKey }) : null;

        return (req, res, next) => {
            if (req.url !== '/api/ai-tip' || req.method !== 'POST') return next();

            let body = '';
            req.on('data', (chunk) => { body += chunk; });
            req.on('end', async () => {
                res.setHeader('Content-Type', 'application/json');

                if (!client) {
                    res.statusCode = 503;
                    res.end(JSON.stringify({ ok: false, error: 'ANTHROPIC_API_KEY_NOT_SET' }));
                    return;
                }

                try {
                    const { typeName, body: flavorText, scores } = JSON.parse(body);
                    if (typeof typeName !== 'string' || typeof flavorText !== 'string' || !scores) {
                        res.statusCode = 400;
                        res.end(JSON.stringify({ ok: false, error: 'INVALID_INPUT' }));
                        return;
                    }

                    const message = await client.messages.create({
                        model: 'claude-opus-4-8',
                        max_tokens: 300,
                        output_config: { effort: 'low' },
                        system:
                            '너는 어린이용 인지훈련 게임 "브레인테이블"의 결과 리포트 카드에 들어갈 ' +
                            '"AI의 Tip" 한 줄 문구를 작성하는 도우미다. 대상은 어린이이며, 말투는 따뜻하고 ' +
                            '장난스럽고 응원하는 느낌이어야 한다. 아래 정보(고양이 유형 이름, 유형 설명, ' +
                            '단순선택/억제지속/간섭선택 3개 영역 점수(0~100))를 참고해서, 점수 중 상대적으로 ' +
                            '높거나 낮은 영역을 살짝 언급하며 개인화된 느낌을 주는 한 문장을 한국어로 작성해라. ' +
                            '조건: 1문장(20~50자), 이모지 최대 1개, 유형 설명 문장을 그대로 반복하지 말 것, ' +
                            '진단이나 평가처럼 딱딱하게 말하지 말 것. 출력은 문구 한 줄만, 다른 설명이나 인용부호 없이.',
                        messages: [{
                            role: 'user',
                            content:
                                `유형 이름: ${typeName}\n` +
                                `유형 설명: ${flavorText}\n` +
                                `점수 — 단순선택: ${scores.selective}, 억제지속: ${scores.inhibition}, 간섭선택: ${scores.interference}`,
                        }],
                    });

                    const textBlock = message.content.find((b) => b.type === 'text');
                    const tip = textBlock && 'text' in textBlock ? textBlock.text.trim() : '';
                    if (!tip) {
                        res.statusCode = 502;
                        res.end(JSON.stringify({ ok: false, error: 'EMPTY_RESPONSE' }));
                        return;
                    }
                    res.end(JSON.stringify({ ok: true, tip }));
                } catch (err) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ ok: false, error: String(err?.message ?? err) }));
                }
            });
        };
    };

    return {
        name: 'ai-tip',
        configureServer(server) {
            server.middlewares.use(makeHandler());
        },
        configurePreviewServer(server) {
            server.middlewares.use(makeHandler());
        },
    };
}
