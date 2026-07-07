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
    /** LEFT_RAISE/RIGHT_RAISE: 한쪽 손목이 시행 기준선(자극 제시 순간의 위치)보다 이만큼 위로 올라와야 함 */
    raiseMarginFromNeutral: number;
    /** HANDS_DOWN: 양 손목이 시행 기준선보다 이만큼 아래로 내려가야 함 */
    downMarginFromNeutral: number;
    /** 최소 재발화 간격(ms) */
    cooldownMs: number;
}

export type GestureSource = 'mediapipe' | 'keyboard';

export interface GestureFiredPayload {
    gesture: GestureEvent;
    timestamp: number;
    source: GestureSource;
}
