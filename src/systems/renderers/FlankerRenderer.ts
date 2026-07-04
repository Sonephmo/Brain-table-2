import Phaser from 'phaser';
import { BaseRenderer } from './IGameRenderer';
import type { Direction, StimulusDef, TrialLogRow } from '../trial/types';
import { GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../../game/constants';

const MOUSE_GAP = 210;   // 쥐 사이 간격
const CENTER_Y = GAME_HEIGHT / 2 + 40;

/**
 * 게임3(사냥하기) 플랭커 렌더러 — 쥐 5마리를 일렬로 제시.
 * 쥐 아트가 없으면 방향 화살표 placeholder로 그린다.
 * 가운데 쥐는 하이라이트 링으로 강조(중앙 강조 표시 — 기획 필요요소).
 */
export class FlankerRenderer extends BaseRenderer {
    private bgRect!: Phaser.GameObjects.Rectangle;
    private stimulusObjs: Phaser.GameObjects.GameObject[] = [];
    private centerRing!: Phaser.GameObjects.Ellipse;
    private bgColors: Record<string, number>;

    constructor(scene: Phaser.Scene, config: any, opts?: { bgColors?: Record<string, number> }) {
        super(scene, config);
        this.bgColors = opts?.bgColors ?? {};
    }

    create(): void {
        this.bgRect = this.keep(this.scene.add.rectangle(
            GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x3a3226,
        ).setDepth(LAYER_DEPTH.BACKGROUND));

        // 가운데 쥐 위치 강조 링 (항상 표시 — 어디를 봐야 하는지 안내)
        this.centerRing = this.keep(this.scene.add.ellipse(
            GAME_WIDTH / 2, CENTER_Y, 190, 190, 0xffffff, 0,
        ).setStrokeStyle(5, 0xfbbf24, 0.9).setDepth(LAYER_DEPTH.GAME_OBJECT - 1));

        this.setLevel(0);
    }

    setLevel(level: number): void {
        const key = this.config.levels[level]?.visual.background ?? '';
        if (this.scene.textures.exists(key)) {
            this.keep(this.scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key)
                .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
                .setDepth(LAYER_DEPTH.BACKGROUND + 1));
        } else {
            this.bgRect.setFillStyle(this.bgColors[key] ?? 0x3a3226);
        }
    }

    showStimulus(stimulus: StimulusDef): void {
        if (stimulus.kind !== 'DIRECTION_ARRAY') return;
        this.clearStimulus();

        const size = this.config.levels[0].visual.stimulusSize as number;
        const dirs: Direction[] = [
            stimulus.flankerDirections[0],
            stimulus.flankerDirections[1],
            stimulus.centerDirection,
            stimulus.flankerDirections[2],
            stimulus.flankerDirections[3],
        ];

        const startX = GAME_WIDTH / 2 - 2 * MOUSE_GAP;
        dirs.forEach((dir, i) => {
            const x = startX + i * MOUSE_GAP;
            const isCenter = i === 2;
            const assetKey = `g3_mouse_${dir}`;

            if (this.scene.textures.exists(assetKey)) {
                const img = this.scene.add.image(x, CENTER_Y, assetKey)
                    .setDisplaySize(size, size)
                    .setDepth(LAYER_DEPTH.GAME_OBJECT + (isCenter ? 1 : 0));
                this.stimulusObjs.push(img);
            } else {
                // placeholder: 쥐 몸통(타원) + 방향 화살표(삼각형)
                const body = this.scene.add.ellipse(x, CENTER_Y, size * 0.9, size * 0.66, isCenter ? 0xf1f5f9 : 0x9ca3af)
                    .setStrokeStyle(3, 0x374151)
                    .setDepth(LAYER_DEPTH.GAME_OBJECT);
                const tri = this.makeArrow(x, CENTER_Y, dir, size * 0.34, isCenter ? 0xdc2626 : 0x1f2937);
                this.stimulusObjs.push(body, tri);
            }
        });

        // 등장 펄스 (가운데 강조 링)
        this.scene.tweens.add({
            targets: this.centerRing, scale: { from: 1.12, to: 1 }, duration: 150,
        });
    }

    private makeArrow(x: number, y: number, dir: Direction, r: number, color: number): Phaser.GameObjects.Triangle {
        // 방향별 꼭짓점 (삼각형이 dir 쪽을 가리킴)
        let pts: [number, number, number, number, number, number];
        switch (dir) {
            case 'left':  pts = [-r, 0, r, -r * 0.8, r, r * 0.8]; break;
            case 'right': pts = [r, 0, -r, -r * 0.8, -r, r * 0.8]; break;
            case 'up':    pts = [0, -r, -r * 0.8, r, r * 0.8, r]; break;
            case 'down':  pts = [0, r, -r * 0.8, -r, r * 0.8, -r]; break;
        }
        return this.scene.add.triangle(x, y, pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], color)
            .setDepth(LAYER_DEPTH.GAME_OBJECT + 2);
    }

    showFeedback(row: TrialLogRow): void {
        const good = row.responseType === 'correct';
        const bad = row.responseType === 'wrong_movement' || row.responseType === 'false_alarm';
        if (!good && !bad) return;

        const ring = this.scene.add.ellipse(
            GAME_WIDTH / 2, CENTER_Y, 150, 150, good ? 0x4ade80 : 0xef4444, 0.5,
        ).setDepth(LAYER_DEPTH.FEEDBACK_EFFECT);
        this.scene.tweens.add({
            targets: ring, scale: 1.7, alpha: 0, duration: 280,
            onComplete: () => ring.destroy(),
        });
    }

    private clearStimulus(): void {
        for (const o of this.stimulusObjs) {
            this.scene.tweens.killTweensOf(o);
            o.destroy();
        }
        this.stimulusObjs = [];
    }

    destroy(): void {
        this.clearStimulus();
        super.destroy();
    }
}
