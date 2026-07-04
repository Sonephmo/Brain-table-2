import Phaser from 'phaser';
import { SCENES } from '../game/constants';
import { eventBus, Events } from '../game/eventBus';
import { gestureService } from '../input/GestureService';
import type { GestureEvent, GestureSource } from '../input/gestures/types';
import type { TrialLogRow } from '../systems/trial/types';

const MAX_LOG = 5;

interface FiredLogEntry {
    gesture: GestureEvent;
    source: GestureSource;
    atMs: number;
}

// 현장 운영/임계값 튜닝용 오버레이. 백틱(`)으로 토글. 표시 전용 — 판정은 GestureService가 담당.
export default class DebugOverlayScene extends Phaser.Scene {
    private visible = false;
    private text!: Phaser.GameObjects.Text;
    private fireLog: FiredLogEntry[] = [];
    private lastTrial: TrialLogRow | null = null;

    private onGestureFired = (payload: { gesture: GestureEvent; timestamp: number; source: GestureSource }): void => {
        this.fireLog.unshift({ gesture: payload.gesture, source: payload.source, atMs: payload.timestamp });
        if (this.fireLog.length > MAX_LOG) this.fireLog.length = MAX_LOG;
    };

    private onTrialLogged = (row: TrialLogRow): void => {
        this.lastTrial = row;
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

        eventBus.on(Events.GESTURE_FIRED, this.onGestureFired);
        eventBus.on(Events.TRIAL_LOGGED, this.onTrialLogged);

        this.events.once('shutdown', () => {
            eventBus.off(Events.GESTURE_FIRED, this.onGestureFired);
            eventBus.off(Events.TRIAL_LOGGED, this.onTrialLogged);
        });
    }

    update(): void {
        if (!this.visible) return;

        const p = gestureService.getLastPose();
        const fmt = (v: number | undefined) => (v === undefined ? '-' : v.toFixed(3));
        const now = performance.now();
        const t = this.lastTrial;

        const lines = [
            'DEBUG OVERLAY (` 토글)',
            `FPS: ${Math.round(this.game.loop.actualFps)}`,
            `pose visible: ${p?.visible ?? false}`,
            `nose.y: ${fmt(p?.nose?.y)}  lShoulder.y: ${fmt(p?.leftShoulder?.y)}  rShoulder.y: ${fmt(p?.rightShoulder?.y)}`,
            `lWrist.y: ${fmt(p?.leftWrist?.y)}  rWrist.y: ${fmt(p?.rightWrist?.y)}`,
            `gesture arm state: ${gestureService.getArmState()}`,
            '-- last trial --',
            t ? `${t.blockId} lv${t.difficultyLevel} #${t.trialIndex} ${t.stimulusId} → ${t.responseType}${t.reactionTimeMs !== null ? ` (${Math.round(t.reactionTimeMs)}ms)` : ''}` : '(없음)',
            '-- last gestures --',
            ...this.fireLog.map(f => `${f.gesture} (${f.source}) t-${Math.round(now - f.atMs)}ms`),
        ];
        this.text.setText(lines);
    }
}
