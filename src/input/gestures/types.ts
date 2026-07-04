export interface HandPoint {
    x: number;
    y: number;
}

/** 1인용 포즈 상태 — MediaPipe PoseLandmarker 결과에서 추출 */
export interface PlayerPose {
    visible: boolean;
    nose: HandPoint | null;
    leftShoulder: HandPoint | null;
    rightShoulder: HandPoint | null;
    leftWrist: HandPoint | null;
    rightWrist: HandPoint | null;
    handCenter: HandPoint | null;
}

/** 3개 게임이 공유하는 4가지 상호배타적 제스처 반응 */
export type GestureEvent = 'ARMS_UP' | 'HANDS_DOWN' | 'LEFT_RAISE' | 'RIGHT_RAISE';

export interface GestureThresholds {
    /** ARMS_UP: 양 손목이 코보다 이만큼 위에 있어야 함 */
    upMarginFromNose: number;
    /** LEFT_RAISE/RIGHT_RAISE: 한쪽 손목이 그 어깨보다 이만큼 위에 있어야 함 */
    midMarginFromShoulder: number;
    /** HANDS_DOWN: 양 손목이 캘리브레이션된 중립 위치보다 이만큼 아래 있어야 함 */
    downMarginFromNeutral: number;
    /** 재무장(reset)에 필요한, 중립 위치로부터의 허용 오차 */
    resetMarginFromNeutral: number;
    /** 최소 재발화 간격(ms) */
    cooldownMs: number;
}

export type GestureSource = 'mediapipe' | 'keyboard';

export interface GestureFiredPayload {
    gesture: GestureEvent;
    timestamp: number;
    source: GestureSource;
}
