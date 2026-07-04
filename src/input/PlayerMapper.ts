import { mirrorCamera } from '../config/inputThresholds';
import type { HandPoint, PlayerPose } from './gestures/types';

// ── MediaPipe Pose 랜드마크 인덱스 ──────────────────────────────────────────
const LM_NOSE           = 0;
const LM_LEFT_SHOULDER  = 11;
const LM_RIGHT_SHOULDER = 12;
const LM_LEFT_WRIST     = 15;
const LM_RIGHT_WRIST    = 16;

const MIN_VISIBILITY = 0.45; // 이 값 미만이면 해당 랜드마크 무시

// EMA 스무딩 계수 (0~1): 낮을수록 부드럽고 반응이 느림, 높을수록 즉각적이지만 떨림
const EMA_ALPHA = 0.4;

interface Smoothed {
    nose: HandPoint | null;
    leftShoulder: HandPoint | null;
    rightShoulder: HandPoint | null;
    leftWrist: HandPoint | null;
    rightWrist: HandPoint | null;
}

/**
 * v1과 달리 1인용이므로 좌우 x좌표 기반 P1/P2 분할 로직이 없다.
 * poseLandmarkSets[0] (가장 먼저 감지된 사람)만 사용한다.
 */
export class PlayerMapper {
    private smoothed: Smoothed = {
        nose: null, leftShoulder: null, rightShoulder: null, leftWrist: null, rightWrist: null,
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
            this.smoothed = { nose: null, leftShoulder: null, rightShoulder: null, leftWrist: null, rightWrist: null };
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

        const ema = (current: HandPoint | null, prev: HandPoint | null): HandPoint | null => {
            if (!current) return null;
            if (!prev) return current;
            return {
                x: EMA_ALPHA * current.x + (1 - EMA_ALPHA) * prev.x,
                y: EMA_ALPHA * current.y + (1 - EMA_ALPHA) * prev.y,
            };
        };

        const nose          = ema(pick(LM_NOSE),           this.smoothed.nose);
        const leftShoulder   = ema(pick(LM_LEFT_SHOULDER),  this.smoothed.leftShoulder);
        const rightShoulder  = ema(pick(LM_RIGHT_SHOULDER), this.smoothed.rightShoulder);
        const leftWrist      = ema(pick(LM_LEFT_WRIST),     this.smoothed.leftWrist);
        const rightWrist     = ema(pick(LM_RIGHT_WRIST),    this.smoothed.rightWrist);

        this.smoothed = { nose, leftShoulder, rightShoulder, leftWrist, rightWrist };

        const handCenter: HandPoint | null =
            leftWrist && rightWrist
                ? { x: (leftWrist.x + rightWrist.x) / 2, y: (leftWrist.y + rightWrist.y) / 2 }
                : leftWrist ?? rightWrist ?? null;

        this.lastState = {
            visible: true, nose, leftShoulder, rightShoulder, leftWrist, rightWrist, handCenter,
        };
        return this.lastState;
    }

    getState(): PlayerPose {
        return this.lastState;
    }
}
