import type Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../game/constants';
import { gestureService } from '../input/GestureService';

const CURSOR_SIZE = 90;

/**
 * 웹캠으로 추적한 손 위치를 따라다니는 고양이 발 커서.
 * 선택 가능한 대상 위에 있을 때는 쥔 발(cursor_grab), 아니면 편 발(cursor_idle)로 바뀐다.
 * 마우스 커서가 아니라 순수하게 추적된 손 위치만 따라간다 — 마우스 호버는 씬에서 별도로 처리하고,
 * 이 커서는 시각적 피드백(지금 손이 어디 있는지, 무엇 위에 있는지)만 담당한다.
 * 실제 선택/클릭 동작(홀드-투-셀렉트 등)은 아직 연결하지 않았다 — 필요하면 추후 추가.
 */
export class HandCursor {
    private sprite: Phaser.GameObjects.Image;

    constructor(scene: Phaser.Scene) {
        this.sprite = scene.add.image(-200, -200, 'cursor_idle')
            .setDisplaySize(CURSOR_SIZE, CURSOR_SIZE)
            .setDepth(LAYER_DEPTH.HAND_CURSOR)
            .setVisible(false);
    }

    /** @param isOverTarget 현재 추적된 손 위치가 선택 가능한 대상 위에 있는지 */
    update(isOverTarget: boolean): void {
        const pose = gestureService.getLastPose();
        if (!pose?.visible || !pose.handCenter) {
            this.sprite.setVisible(false);
            return;
        }
        this.sprite.setVisible(true);
        this.sprite.setPosition(pose.handCenter.x * GAME_WIDTH, pose.handCenter.y * GAME_HEIGHT);
        this.sprite.setTexture(isOverTarget ? 'cursor_grab' : 'cursor_idle');
    }

    destroy(): void {
        this.sprite.destroy();
    }
}
