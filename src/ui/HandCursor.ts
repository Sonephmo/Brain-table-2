import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../game/constants';
import { gestureService } from '../input/GestureService';
import { handLandmarkerService } from '../input/HandLandmarkerService';

const CURSOR_SIZE = 180; // 요청에 따라 기존(90)의 2배
const HOLD_MS = 900;     // 대상 위에서 주먹을 이 시간만큼 유지하면 선택 트리거
const RING_RADIUS = CURSOR_SIZE / 2 + 14;

/**
 * 웹캠으로 추적한 손 위치를 따라다니는 고양이 발 커서.
 * 손바닥을 편 상태(cursor_idle)가 기본, 주먹을 쥐면 클릭 상태(cursor_grab)로 바뀐다.
 * 선택 가능한 대상 위에서 주먹을 HOLD_MS만큼 유지해야 선택이 트리거된다
 * (마우스 클릭과 동일한 효과) — v1의 주먹-홀드-선택 UX를 그대로 재현한 것.
 */
export class HandCursor {
    private sprite: Phaser.GameObjects.Image;
    private ring: Phaser.GameObjects.Graphics;
    private holdTimer = 0;

    constructor(scene: Phaser.Scene) {
        this.ring = scene.add.graphics()
            .setDepth(LAYER_DEPTH.HAND_CURSOR - 1)
            .setVisible(false);
        this.sprite = scene.add.image(-200, -200, 'cursor_idle')
            .setDisplaySize(CURSOR_SIZE, CURSOR_SIZE)
            .setDepth(LAYER_DEPTH.HAND_CURSOR)
            .setVisible(false);
    }

    /**
     * @param deltaMs 프레임 델타(ms)
     * @param isOverTarget 현재 추적된 손 위치가 선택 가능한 대상 위에 있는지
     * @returns 이번 프레임에 홀드가 완료되어 선택이 트리거되었는지 (호출부에서 즉시 액션 실행)
     */
    update(deltaMs: number, isOverTarget: boolean): boolean {
        const pose = gestureService.getLastPose();
        if (!pose?.visible || !pose.handCenter) {
            this.sprite.setVisible(false);
            this.ring.setVisible(false);
            this.holdTimer = 0;
            return false;
        }

        const x = pose.handCenter.x * GAME_WIDTH;
        const y = pose.handCenter.y * GAME_HEIGHT;
        // 손가락 인식 모델이 아직/영영 안 떠 있으면(로드 실패 등) 주먹 판정 없이
        // 예전 방식(호버-홀드)으로 동작해야 선택이 아예 불가능해지지 않는다.
        const isFist = handLandmarkerService.isRunning() ? handLandmarkerService.getIsFist() : true;

        this.sprite.setVisible(true).setPosition(x, y);
        this.sprite.setTexture(isFist ? 'cursor_grab' : 'cursor_idle');

        if (!isOverTarget || !isFist) {
            this.holdTimer = 0;
            this.ring.setVisible(false);
            return false;
        }

        this.holdTimer += deltaMs;
        const progress = Math.min(this.holdTimer / HOLD_MS, 1);
        this.drawRing(x, y, progress);

        if (this.holdTimer >= HOLD_MS) {
            this.holdTimer = 0;
            this.ring.setVisible(false);
            return true;
        }
        return false;
    }

    private drawRing(x: number, y: number, progress: number): void {
        this.ring.setVisible(true).clear();
        this.ring.lineStyle(8, 0x64748b, 0.5);
        this.ring.strokeCircle(x, y, RING_RADIUS);
        if (progress > 0) {
            this.ring.lineStyle(8, 0x4ade80, 0.95);
            this.ring.beginPath();
            const start = -Math.PI / 2;
            this.ring.arc(x, y, RING_RADIUS, start, start + Math.PI * 2 * progress, false);
            this.ring.strokePath();
        }
    }

    destroy(): void {
        this.sprite.destroy();
        this.ring.destroy();
    }
}
