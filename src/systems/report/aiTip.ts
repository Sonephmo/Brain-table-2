/**
 * 최종 리포트 카드의 "AI의 Tip:" 문구 — 서버(vite/ai-tip-plugin.mjs)를 통해
 * Anthropic API로 사용자 유형/점수를 넣어 한 줄 맞춤 문구를 생성한다.
 *
 * API 키 미설정, 오프라인, 요청 실패 등 어떤 이유로든 실패하면 유형 설명(body)의
 * 마지막 문장("다만 명심하세요 ...")을 그대로 대체 문구로 사용한다 — 화면은 항상
 * 무언가를 보여줘야 하고, 이 폴백은 이미 client에 있는 데이터라 추가 요청이 필요 없다.
 */
export async function fetchAiTip(
    typeName: string,
    body: string,
    scores: { selective: number; inhibition: number; interference: number },
): Promise<string> {
    try {
        const res = await fetch('/api/ai-tip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ typeName, body, scores }),
        });
        const json: { ok: boolean; tip?: string } = await res.json();
        if (json.ok && json.tip) return json.tip;
    } catch (err) {
        console.warn('[aiTip] AI 문구 생성 실패, 폴백 문구 사용:', err);
    }
    return fallbackTip(body);
}

/** body의 마지막 문장("다만 명심하세요 ...")을 폴백 문구로 사용 */
function fallbackTip(body: string): string {
    const lastParagraph = body.trim().split('\n\n').pop() ?? body;
    return lastParagraph.trim();
}
