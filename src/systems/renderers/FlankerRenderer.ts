import Phaser from 'phaser';
import { BaseRenderer } from './IGameRenderer';
import type { Direction, StimulusDef, TrialLogRow } from '../trial/types';
import { GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../../game/constants';
import { ThresholdLine } from './ThresholdLine';

// Code.md(assets/Game C/Ingame) 좌표 그대로: 500x500 슬롯 5개, top 467 → 중심 y=717
const MOUSE_X = [313, 639, 960, 1278, 1607];
const CENTER_Y = 717;
const RING_SIZE = 260; // 500px 쥐 슬롯 안에서 실제 쥐 그림만 감싸는 강조 링 크기
// Effect_Good/Great 표시 위치(left 699 top 236 w627 h347 → 중심)
const FEEDBACK_FX_X = 1012;
const FEEDBACK_FX_Y = 410;

/**
 * 게임3(사냥하기) 플랭커 렌더러 — 쥐 5마리를 일렬로 제시.
 * 쥐 아트가 없으면 방향 화살표 placeholder로 그린다.
 * 가운데 쥐는 하이라이트 링으로 강조(중앙 강조 표시 — 기획 필요요소).
 */
export class FlankerRenderer extends BaseRenderer {
    private bgRect!: Phaser.GameObjects.Rectangle;
    private bgImage?: Phaser.GameObjects.Image;
    private stimulusObjs: Phaser.GameObjects.GameObject[] = [];
    private centerRing!: Phaser.GameObjects.Ellipse;
    private bgColors: Record<string, number>;
    private thresholdLine!: ThresholdLine;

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
            MOUSE_X[2], CENTER_Y, RING_SIZE, RING_SIZE, 0xffffff, 0,
        ).setStrokeStyle(5, 0xfbbf24, 0.9).setDepth(LAYER_DEPTH.GAME_OBJECT - 1));

        this.thresholdLine = new ThresholdLine(this.scene);

        this.setLevel(0);
    }

    setLevel(level: number): void {
        const key = this.config.levels[level]?.visual.background ?? '';
        // 레벨 전용 배경이 없으면 공용 배경(g3_bg)으로 대체 — 전용 아트가 생기면 자동으로 그쪽이 우선된다
        const textureKey = this.scene.textures.exists(key) ? key : (this.scene.textures.exists('g3_bg') ? 'g3_bg' : '');

        if (textureKey) {
            this.bgImage?.destroy(); // 레벨 전환마다 새로 쌓이지 않도록 이전 배경 제거
            this.bgImage = this.scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, textureKey)
                .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
                .setDepth(LAYER_DEPTH.BACKGROUND + 1);
            this.keep(this.bgImage);
        } else {
            this.bgRect.setFillStyle(this.bgColors[key] ?? 0x3a3226);
        }
    }

    setThresholdLineEnabled(enabled: boolean): void {
        this.thresholdLine.setEnabled(enabled);
    }

    showStimulus(stimulus: StimulusDef): void {
        if (stimulus.kind !== 'DIRECTION_ARRAY') return;
        this.clearStimulus();
        this.thresholdLine.show(stimulus.expectedResponse);

        const size = this.config.levels[0].visual.stimulusSize as number;
        const dirs: Direction[] = [
            stimulus.flankerDirections[0],
            stimulus.flankerDirections[1],
            stimulus.centerDirection,
            stimulus.flankerDirections[2],
            stimulus.flankerDirections[3],
        ];

        dirs.forEach((dir, i) => {
            const x = MOUSE_X[i];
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

    // 개발팀용 명세: 시행별 피드백은 0.3초 이내로 끝나야 다음 자극의 방해자극이 되지 않는다.
    // (100ms 등장 + 100ms 유지 + 100ms 소멸 = 300ms) — 정답/오답 모두 같은 위치·크기·타이밍으로
    // 통일해서 그림만 다르게 보여줘야 "이번 게 맞았는지 틀렸는지"가 분명히 구분된다.
    showFeedback(row: TrialLogRow): void {
        const good = row.responseType === 'correct' || row.responseType === 'no_response_correct';
        const key = good ? 'effect_good' : 'effect_miss';
        if (!this.scene.textures.exists(key)) return;

        const fx = this.scene.add.image(FEEDBACK_FX_X, FEEDBACK_FX_Y, key)
            .setDisplaySize(627, 347).setAlpha(0).setScale(0.8).setDepth(LAYER_DEPTH.FEEDBACK_EFFECT);
        this.scene.tweens.add({
            targets: fx, alpha: { from: 0, to: 1 }, scale: { from: 0.8, to: 1 },
            duration: 100, ease: 'Back.easeOut',
            onComplete: () => {
                this.scene.time.delayedCall(100, () => {
                    this.scene.tweens.add({
                        targets: fx, alpha: 0, duration: 100,
                        onComplete: () => fx.destroy(),
                    });
                });
            },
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
        this.thresholdLine.destroy();
        super.destroy();
    }
}
