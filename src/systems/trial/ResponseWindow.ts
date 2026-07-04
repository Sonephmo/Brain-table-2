import type { GestureEvent } from '../../input/gestures/types';
import type { ResponseAction, ResponseType } from './types';
import { ANTICIPATORY_MS } from '../../config/sessionConfig';

export interface WindowResult {
    actualResponse: GestureEvent | 'NONE';
    responseType: ResponseType;
    reactionTimeMs: number | null;
    responseCount: number;
}

/**
 * 한 트라이얼의 반응 윈도우 (자극 onset ~ 다음 자극까지 2초).
 * 윈도우가 닫힐 때(close) 최종 판정한다 — 다중반응 감지를 위해
 * 첫 반응이 왔어도 윈도우는 계속 열어두고 이후 제스처를 계속 센다.
 */
export class ResponseWindow {
    private expected: ResponseAction;
    private firstGesture: GestureEvent | null = null;
    private firstRtMs: number | null = null;
    private count = 0;

    constructor(expected: ResponseAction) {
        this.expected = expected;
    }

    /** @param elapsedInWindowMs 자극 onset 기준 경과시간 */
    onGesture(gesture: GestureEvent, elapsedInWindowMs: number): void {
        this.count++;
        if (this.firstGesture === null) {
            this.firstGesture = gesture;
            this.firstRtMs = elapsedInWindowMs;
        }
    }

    close(): WindowResult {
        const { expected, firstGesture, firstRtMs, count } = this;

        // 반응 없음
        if (firstGesture === null || firstRtMs === null) {
            return expected === 'WITHHOLD'
                ? { actualResponse: 'NONE', responseType: 'CORRECT', reactionTimeMs: null, responseCount: 0 }
                : { actualResponse: 'NONE', responseType: 'OMISSION', reactionTimeMs: null, responseCount: 0 };
        }

        // 억제 트라이얼에서 반응 발생 → 오반응 (억제 실패가 임상적으로 가장 중요한 신호)
        if (expected === 'WITHHOLD') {
            return { actualResponse: firstGesture, responseType: 'COMMISSION', reactionTimeMs: firstRtMs, responseCount: count };
        }

        // 액션 트라이얼: 첫 반응이 기대 제스처와 다름 → 오반응
        if (firstGesture !== expected) {
            return { actualResponse: firstGesture, responseType: 'COMMISSION', reactionTimeMs: firstRtMs, responseCount: count };
        }

        // 첫 반응 일치 — 성급 반응 / 다중반응 / 정반응 순으로 분류
        let responseType: ResponseType = 'CORRECT';
        if (firstRtMs <= ANTICIPATORY_MS) responseType = 'ANTICIPATORY';
        else if (count > 1) responseType = 'MULTIPLE';

        return { actualResponse: firstGesture, responseType, reactionTimeMs: firstRtMs, responseCount: count };
    }
}
