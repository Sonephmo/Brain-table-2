import { mirrorCamera } from '../config/inputThresholds';
import type { HandPoint, PlayerPose } from './gestures/types';

// ── MediaPipe Pose 랜드마크 인덱스 ──────────────────────────────────────────
const LM_NOSE           = 0;
const LM_LEFT_SHOULDER  = 11;
const LM_RIGHT_SHOULDER = 12;
const LM_LEFT_WRIST     = 15;
const LM_RIGHT_WRIST    = 16;

const MIN_VISIBILITY = 0.35; // 이 값 미만이면 해당 랜드마크 무시 (빠른 동작 중 순간적 신뢰도 저하가 잦아 완화)

// EMA 스무딩 계수 (0~1): 낮을수록 부드럽고 반응이 느림, 높을수록 즉각적이지만 떨림
// 제스처 판정(GestureClassifier)은 반응성이 중요해 기존 값(0.4)을 유지한다.
const EMA_ALPHA = 0.4;

// 손 커서(handCenter) 전용 — 제스처 판정과 무관하게 시각적 커서에만 쓰이므로
// 더 강하게 스무딩해서 떨림을 줄인다. 값이 낮을수록 더 부드럽고 느리게 따라간다.
const CURSOR_EMA_ALPHA = 0.10;

interface Smoothed {
    nose: HandPoint | null;
    leftShoulder: HandPoint | null;
    rightShoulder: HandPoint | null;
    leftWrist: HandPoint | null;
    rightWrist: HandPoint | null;
    handCenter: HandPoint | null;
}

/**
 * v1과 달리 1인용이므로 좌우 x좌표 기반 P1/P2 분할 로직이 없다.
 * poseLandmarkSets[0] (가장 먼저 감지된 사람)만 사용한다.
 */
export class PlayerMapper {
    private smoothed: Smoothed = {
        nose: null, leftShoulder: null, rightShoulder: null, leftWrist: null, rightWrist: null, handCenter: null,
    };
    private lastState: PlayerPose = this.emptyState();

    private emptyState(): PlayerPose {
        return {
            visible: false, nose: null, leftShoulder: null, rightShoulder: null,
            leftWrist: null, rightWrist: null, handCenter: null,
        };
    }

    /**
     * @param poseLandmarkSets  result.landmarks from PoseLandmarker.detectForVideo()
     */
    map(poseLandmarkSets: any[][]): PlayerPose {
        const landmarks = poseLandmarkSets?.[0];
        if (!landmarks?.length) {
            this.smoothed = { nose: null, leftShoulder: null, rightShoulder: null, leftWrist: null, rightWrist: null, handCenter: null };
            this.lastState = this.emptyState();
            return this.lastState;
        }

        const pick = (idx: number): HandPoint | null => {
            const lm = landmarks[idx];
            if (!lm) return null;
            if (lm.visibility !== undefined && lm.visibility < MIN_VISIBILITY) return null;
            const x = mirrorCamera ? 1.0 - lm.x : lm.x;
            return { x, y: lm.y };
        };

        // current가 null이어도(빠른 동작 중 순간적으로 신뢰도가 MIN_VISIBILITY 밑으로 떨어진 프레임)
        // 곧바로 null을 반환하면 그 프레임에서 손목이 통째로 "안 보임" 처리되어 제스처 판정 전체가
        // 스킵된다(GestureClassifier가 두 손목 다 non-null이어야 판정하므로). 사람이 화면에서
        // 사라진 게 아니라 잠깐 신뢰도만 떨어진 것이므로, 마지막으로 알려진 위치를 유지한다.
        const ema = (current: HandPoint | null, prev: HandPoint | null, alpha = EMA_ALPHA): HandPoint | null => {
            if (!current) return prev ?? null;
            if (!prev) return current;
            return {
                x: alpha * current.x + (1 - alpha) * prev.x,
                y: alpha * current.y + (1 - alpha) * prev.y,
            };
        };

        const nose          = ema(pick(LM_NOSE),           this.smoothed.nose);
        const leftShoulder   = ema(pick(LM_LEFT_SHOULDER),  this.smoothed.leftShoulder);
        const rightShoulder  = ema(pick(LM_RIGHT_SHOULDER), this.smoothed.rightShoulder);
        const leftWrist      = ema(pick(LM_LEFT_WRIST),     this.smoothed.leftWrist);
        const rightWrist     = ema(pick(LM_RIGHT_WRIST),    this.smoothed.rightWrist);

        // 손 커서(handCenter)는 양손 평균이 아니라 한 손만 사용한다 — 반대쪽 팔이
        // 살짝만 움직여도 평균이 흔들리는 문제를 없애기 위해. 오른손 우선, 없으면 왼손.
        // 제스처 판정에 쓰이는 leftWrist/rightWrist 자체는 그대로 두고(EMA_ALPHA),
        // handCenter에만 별도로 더 강한 스무딩(CURSOR_EMA_ALPHA)을 추가로 적용한다.
        const primaryWrist = rightWrist ?? leftWrist ?? null;
        const handCenter = ema(primaryWrist, this.smoothed.handCenter, CURSOR_EMA_ALPHA);

        this.smoothed = { nose, leftShoulder, rightShoulder, leftWrist, rightWrist, handCenter };

        this.lastState = {
            visible: true, nose, leftShoulder, rightShoulder, leftWrist, rightWrist, handCenter,
        };
        return this.lastState;
    }

    getState(): PlayerPose {
        return this.lastState;
    }
}
