import Phaser from 'phaser';
import { SCENES } from '../game/constants';
import { eventBus, Events } from '../game/eventBus';
import { GestureClassifier } from '../input/gestures/GestureClassifier';
import { gestureThresholds } from '../config/inputThresholds';
import type { PlayerPose, GestureEvent, GestureSource } from '../input/gestures/types';

const MAX_LOG = 5;

interface FiredLogEntry {
    gesture: GestureEvent;
    source: GestureSource;
    atMs: number;
}

// 현장 운영/튜닝용 오버레이. 백틱(`)으로 토글.
// phase 3~6에서 CognitiveGameScene이 자체 GestureClassifier를 갖게 되면
// 여기서는 순수 표시/튜닝 역할만 남기고 판정 소유권은 게임 씬으로 옮겨간다.
export default class DebugOverlayScene extends Phaser.Scene {
    private visible = false;
    private text!: Phaser.GameObjects.Text;
    private classifier = new GestureClassifier(gestureThresholds);
    private lastPose: PlayerPose | null = null;
    private fireLog: FiredLogEntry[] = [];

    private onPose = (pose: PlayerPose): void => {
        this.lastPose = pose;
        const fired = this.classifier.update(pose, performance.now());
        if (fired) {
            eventBus.emit(Events.GESTURE_FIRED, { gesture: fired, timestamp: performance.now(), source: 'mediapipe' });
        }
    };

    private onGestureFired = (payload: { gesture: GestureEvent; timestamp: number; source: GestureSource }): void => {
        this.fireLog.unshift({ gesture: payload.gesture, source: payload.source, atMs: payload.timestamp });
        if (this.fireLog.length > MAX_LOG) this.fireLog.length = MAX_LOG;
    };

    constructor() {
        super(SCENES.DEBUG_OVERLAY);
    }

    create(): void {
        this.text = this.add.text(16, 16, 'DEBUG', {
            fontSize: '18px', color: '#00ff00', backgroundColor: '#000000',
            padding: { x: 8, y: 6 },
        }).setDepth(1000).setScrollFactor(0).setVisible(false);

        this.input.keyboard?.on('keydown-BACKTICK', () => {
            this.visible = !this.visible;
            this.text.setVisible(this.visible);
        });

        eventBus.on(Events.VISION_POSE, this.onPose);
        eventBus.on(Events.GESTURE_FIRED, this.onGestureFired);

        this.events.once('shutdown', () => {
            eventBus.off(Events.VISION_POSE, this.onPose);
            eventBus.off(Events.GESTURE_FIRED, this.onGestureFired);
        });
    }

    update(): void {
        if (!this.visible) return;

        const p = this.lastPose;
        const fmt = (v: number | undefined) => (v === undefined ? '-' : v.toFixed(3));
        const now = performance.now();

        const lines = [
            'DEBUG OVERLAY (` 토글)',
            `FPS: ${Math.round(this.game.loop.actualFps)}`,
            `pose visible: ${p?.visible ?? false}`,
            `nose.y: ${fmt(p?.nose?.y)}  leftShoulder.y: ${fmt(p?.leftShoulder?.y)}  rightShoulder.y: ${fmt(p?.rightShoulder?.y)}`,
            `leftWrist.y: ${fmt(p?.leftWrist?.y)}  rightWrist.y: ${fmt(p?.rightWrist?.y)}`,
            `gesture arm state: ${this.classifier.getArmState()}`,
            '-- last fired --',
            ...this.fireLog.map(f => `${f.gesture} (${f.source}) t-${Math.round(now - f.atMs)}ms`),
        ];
        this.text.setText(lines);
    }
}
