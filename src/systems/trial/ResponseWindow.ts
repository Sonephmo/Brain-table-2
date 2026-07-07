import type { GestureEvent } from '../../input/gestures/types';
import type { ResponseAction, ResponseType } from './types';
import { ANTICIPATORY_MS } from '../../config/sessionConfig';

export interface WindowResult {
    actualResponse: GestureEvent | null;
    responseType: ResponseType;
    reactionTimeMs: number | null;
    responseCount: number;
    trackingLost: boolean;
}

/**
 * 한 트라이얼의 반응 윈도우 (자극 onset ~ 다음 자극까지 2초).
 * 다중반응 감지를 위해 첫 반응 후에도 윈도우를 닫지 않고 제스처를 계속 센다.
 *
 * 판정 기준 (개발팀용 명세 5/6):
 * - 억제 trial(비목표/No-Go): 무반응 → no_response_correct / 반응 → false_alarm
 * - 액션 trial(목표/Go/방향): 무반응 → miss
 *   / 첫 반응이 잘못된 동작 → wrong_movement
 *   / 첫 반응이 정답 동작: RT ≤ 200ms → anticipatory (정반응 아님)
 *     / 2회 이상 반응 → multiple_response (오반응 계열)
 *     / 그 외 → correct
 */
export class ResponseWindow {
    private expected: ResponseAction;
    private firstGesture: GestureEvent | null = null;
    private firstRtMs: number | null = null;
    private count = 0;
    // 명세 18-5: 이 윈도우 동안 포즈가 보였던/안 보였던 프레임 수 — 절반 이상 안 보이면 트래킹 실패로 본다
    private visibleSamples = 0;
    private totalSamples = 0;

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

    /** 매 프레임 호출 — 이번 프레임에 포즈가 잡혔는지 */
    onPoseSample(visible: boolean): void {
        this.totalSamples++;
        if (visible) this.visibleSamples++;
    }

    private isTrackingLost(): boolean {
        return this.totalSamples > 0 && this.visibleSamples / this.totalSamples < 0.5;
    }

    close(): WindowResult {
        const { expected, firstGesture, firstRtMs, count } = this;
        const trackingLost = this.isTrackingLost();

        // 반응 없음
        if (firstGesture === null || firstRtMs === null) {
            return expected === 'WITHHOLD'
                ? { actualResponse: null, responseType: 'no_response_correct', reactionTimeMs: null, responseCount: 0, trackingLost }
                : { actualResponse: null, responseType: 'miss', reactionTimeMs: null, responseCount: 0, trackingLost };
        }

        // 억제 trial에서 반응 발생 — 억제 실패가 임상적으로 가장 중요한 신호라 다중/성급 여부보다 우선
        if (expected === 'WITHHOLD') {
            return { actualResponse: firstGesture, responseType: 'false_alarm', reactionTimeMs: firstRtMs, responseCount: count, trackingLost };
        }

        // 액션 trial: 잘못된 동작
        if (firstGesture !== expected) {
            return { actualResponse: firstGesture, responseType: 'wrong_movement', reactionTimeMs: firstRtMs, responseCount: count, trackingLost };
        }

        // 정답 동작 — 성급/다중/정반응 순으로 분류
        let responseType: ResponseType = 'correct';
        if (firstRtMs <= ANTICIPATORY_MS) responseType = 'anticipatory';
        else if (count > 1) responseType = 'multiple_response';

        return { actualResponse: firstGesture, responseType, reactionTimeMs: firstRtMs, responseCount: count, trackingLost };
    }
}
