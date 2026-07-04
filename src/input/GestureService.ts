import { eventBus, Events } from '../game/eventBus';
import { GestureClassifier } from './gestures/GestureClassifier';
import { gestureThresholds } from '../config/inputThresholds';
import type { PlayerPose } from './gestures/types';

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
}

export const gestureService = new GestureService();
