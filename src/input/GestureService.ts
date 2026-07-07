import { eventBus, Events } from '../game/eventBus';
import { GestureClassifier } from './gestures/GestureClassifier';
import { gestureThresholds } from '../config/inputThresholds';
import type { GestureEvent, PlayerPose } from './gestures/types';

/**
 * 앱 전역에서 단 하나의 GestureClassifier만 실행해 포즈→제스처 분류를 담당한다.
 * (씬마다 분류기를 두면 GESTURE_FIRED가 중복 발화하므로 금지)
 *
 * - CameraCheckScene: calibrate()로 게임별 기본자세 중립점 캘리브레이션
 * - CognitiveGameScene: 매 자극 제시마다 reset()으로 재무장
 * - DebugOverlayScene: 표시 전용 (getArmState 참조만)
 */
class GestureService {
    private classifier = new GestureClassifier(gestureThresholds);
    private started = false;
    private lastPose: PlayerPose | null = null;

    private onPose = (pose: PlayerPose): void => {
        this.lastPose = pose;
        const fired = this.classifier.update(pose, performance.now());
        if (fired) {
            eventBus.emit(Events.GESTURE_FIRED, {
                gesture: fired,
                timestamp: performance.now(),
                source: 'mediapipe',
            });
        }
    };

    start(): void {
        if (this.started) return;
        this.started = true;
        eventBus.on(Events.VISION_POSE, this.onPose);
    }

    calibrate(pose: PlayerPose): void {
        this.classifier.calibrateNeutral(pose);
    }

    /** 현재 포즈로 즉시 캘리브레이션 (포즈가 없으면 false) */
    calibrateFromCurrent(): boolean {
        if (!this.lastPose?.visible || !this.lastPose.leftWrist || !this.lastPose.rightWrist) return false;
        this.classifier.calibrateNeutral(this.lastPose);
        return true;
    }

    reset(): void {
        this.classifier.reset();
    }

    getArmState(): string {
        return this.classifier.getArmState();
    }

    getLastPose(): PlayerPose | null {
        return this.lastPose;
    }

    /**
     * 특정 제스처의 판정 기준선을 정규화 y좌표(0~1)로 반환 — null이면 아직 캘리브레이션이
     * 안 됐거나(HANDS_DOWN/LEFT_RAISE/RIGHT_RAISE) 코가 안 잡힌 상태(ARMS_UP).
     */
    getThresholdY(gesture: GestureEvent): number | null {
        if (!this.lastPose) return null;
        return this.classifier.getThresholdY(gesture, this.lastPose);
    }
}

export const gestureService = new GestureService();
