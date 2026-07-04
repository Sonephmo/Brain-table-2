import type { GestureThresholds } from '../input/gestures/types';

/** 웹캠이 좌우 반전되어 있으면 true (v1과 동일 정책) */
export const mirrorCamera = true;

/** 게임별로 다른 임계값이 필요해지면 gameId별 오버라이드를 추가한다 */
export const gestureThresholds: GestureThresholds = {
    upMarginFromNose: 0.04,
    midMarginFromShoulder: 0.04,
    downMarginFromNeutral: 0.10,
    resetMarginFromNeutral: 0.03,
    cooldownMs: 200,
};
