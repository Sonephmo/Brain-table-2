import type { GestureThresholds } from '../input/gestures/types';

/** 웹캠이 좌우 반전되어 있으면 true (v1과 동일 정책) */
export const mirrorCamera = true;

/**
 * 게임별로 다른 임계값이 필요해지면 gameId별 오버라이드를 추가한다.
 * 판정은 "자극 제시 순간의 손 위치(시행 기준선)에서 얼마나 움직였는가"의 상대 기준
 * (GestureClassifier 참고) — margin은 그 이동량 문턱이다(정규화 화면높이 비율).
 */
export const gestureThresholds: GestureThresholds = {
    upMarginFromNose: 0.025,
    raiseMarginFromNeutral: 0.05,
    downMarginFromNeutral: 0.07,
    cooldownMs: 200,
};
