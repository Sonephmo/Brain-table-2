import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../../game/constants';
import { gestureService } from '../../input/GestureService';
import type { ResponseAction } from '../trial/types';

/**
 * 캘리브레이션된 제스처 판정 기준선을 화면에 그린다.
 * 튜토리얼에서 "이 선 위/아래로 손을 들어주세요"라고 가르친 시각적 기준을
 * 실제 게임에서도 볼 수 있게 해서, 판정 임계값을 안 건드리고도 체감 인식률을 높인다.
 */
export class ThresholdLine {
    private graphics: Phaser.GameObjects.Graphics;
    private enabled = true;
    private lastExpected: ResponseAction | null = null;

    constructor(scene: Phaser.Scene) {
        this.graphics = scene.add.graphics().setDepth(LAYER_DEPTH.GAME_OBJECT - 2);
    }

    /** 지금은 Stage 1(사전측정)에서만 보여준다 — 꺼지면 이후 show() 호출도 그리지 않는다 */
    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        if (!enabled) this.graphics.clear();
        else if (this.lastExpected) this.show(this.lastExpected);
    }

    /**
     * 새 자극이 제시될 때 호출 — 기대 반응에 맞는 기준선을 그린다.
     * ARMS_UP은 코 위치 기준이라 자극 제시 시점의 코 높이로 고정되지만(트라이얼 내내 매 프레임
     * 재계산하진 않음), 판정 자체는 계속 실시간 코 위치를 쓰므로 안내선일 뿐 실제 기준과는 무관하다.
     */
    show(expectedResponse: ResponseAction): void {
        this.lastExpected = expectedResponse;
        this.graphics.clear();
        if (!this.enabled || expectedResponse === 'WITHHOLD') return;

        const normY = gestureService.getThresholdY(expectedResponse);
        if (normY === null) return;

        const y = Phaser.Math.Clamp(normY, 0, 1) * GAME_HEIGHT;
        this.drawDashedLine(0, y, GAME_WIDTH, y, 0xfbbf24, 5);
    }

    private drawDashedLine(
        x1: number, y1: number, x2: number, y2: number,
        color: number, thickness: number, dash = 26, gap = 18,
    ): void {
        this.graphics.lineStyle(thickness, color, 0.85);
        const total = Phaser.Math.Distance.Between(x1, y1, x2, y2);
        if (total <= 0) return;
        const dx = (x2 - x1) / total, dy = (y2 - y1) / total;
        let d = 0;
        while (d < total) {
            const seg = Math.min(dash, total - d);
            this.graphics.beginPath();
            this.graphics.moveTo(x1 + dx * d, y1 + dy * d);
            this.graphics.lineTo(x1 + dx * (d + seg), y1 + dy * (d + seg));
            this.graphics.strokePath();
            d += dash + gap;
        }
    }

    destroy(): void {
        this.graphics.destroy();
    }
}
