import Phaser from 'phaser';
import { BaseRenderer } from './IGameRenderer';
import type { StimulusDef, TrialLogRow } from '../trial/types';
import { GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../../game/constants';
import { ThresholdLine } from './ThresholdLine';

/**
 * 게임1(장난치기)/게임2(햇살 명당) 공용 단일 자극 렌더러.
 * 중앙에 자극 카드 하나를 제시한다. 실제 아트(assetKey 텍스처)가 로드되어 있으면
 * 이미지를, 없으면 placeholder(색상 도형+라벨)를 그린다.
 *
 * 자극 크기·명도·대비는 전 레벨 동일 (stimulusSize는 config에서 고정),
 * 배경만 레벨에 따라 바뀐다.
 */
export class SimpleStimulusRenderer extends BaseRenderer {
    private bgRect!: Phaser.GameObjects.Rectangle;
    private bgImage: Phaser.GameObjects.Image | null = null;
    private stimulusObjs: Phaser.GameObjects.GameObject[] = [];
    private stimulusY: number;
    private bgColors: Record<string, number>;
    private thresholdLine!: ThresholdLine;
    /** 현재 레벨 — 서브클래스(GameARenderer)가 레벨별 레이아웃을 적용할 때 참조 */
    protected currentLevel = 0;

    constructor(scene: Phaser.Scene, config: any, opts?: { stimulusY?: number; bgColors?: Record<string, number> }) {
        super(scene, config);
        this.stimulusY = opts?.stimulusY ?? GAME_HEIGHT / 2;
        this.bgColors = opts?.bgColors ?? {};
    }

    create(): void {
        this.bgRect = this.keep(this.scene.add.rectangle(
            GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x2b3a4a,
        ).setDepth(LAYER_DEPTH.BACKGROUND));
        this.thresholdLine = new ThresholdLine(this.scene);
        this.setLevel(0);
    }

    /** 자극(과 글로우/피드백)의 중심 좌표 — 서브클래스가 레벨별 위치로 오버라이드 */
    protected getStimulusPos(): { x: number; y: number } {
        return { x: GAME_WIDTH / 2, y: this.stimulusY };
    }

    setLevel(level: number): void {
        this.currentLevel = level;
        const key = this.config.levels[level]?.visual.background ?? '';
        if (this.scene.textures.exists(key)) {
            if (!this.bgImage) {
                this.bgImage = this.keep(this.scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key)
                    .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
                    .setDepth(LAYER_DEPTH.BACKGROUND + 1));
            } else {
                this.bgImage.setTexture(key).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
            }
        } else {
            // placeholder 배경색 (레벨 분위기만 구분, 자극 대비 유지)
            this.bgRect.setFillStyle(this.bgColors[key] ?? 0x2b3a4a);
        }
    }

    setThresholdLineEnabled(enabled: boolean): void {
        this.thresholdLine.setEnabled(enabled);
    }

    showStimulus(stimulus: StimulusDef): void {
        if (stimulus.kind !== 'SIMPLE') return;
        this.clearStimulus();
        this.thresholdLine.show(stimulus.expectedResponse);

        const size = this.config.levels[0].visual.stimulusSize as number;
        const { x: cx, y: cy } = this.getStimulusPos();

        if (this.scene.textures.exists(stimulus.assetKey)) {
            const img = this.scene.add.image(cx, cy, stimulus.assetKey)
                .setDisplaySize(size, size)
                .setDepth(LAYER_DEPTH.GAME_OBJECT);
            this.pop(img);
            this.stimulusObjs.push(img);
        } else {
            // placeholder: 흰 카드 + 색상 도형 + 라벨
            const card = this.scene.add.rectangle(cx, cy, size + 60, size + 60, 0xffffff, 0.92)
                .setStrokeStyle(6, 0x333333)
                .setDepth(LAYER_DEPTH.GAME_OBJECT);
            const shape = this.scene.add.ellipse(cx, cy - 18, size * 0.62, size * 0.62, stimulus.placeholderColor ?? 0x888888)
                .setDepth(LAYER_DEPTH.GAME_OBJECT + 1);
            const label = this.scene.add.text(cx, cy + size * 0.34, stimulus.label, {
                fontSize: '30px', color: '#222222', fontStyle: 'bold',
            }).setOrigin(0.5).setDepth(LAYER_DEPTH.GAME_OBJECT + 1);
            this.pop(card); this.pop(shape); this.pop(label);
            this.stimulusObjs.push(card, shape, label);
        }
    }

    showFeedback(row: TrialLogRow): void {
        // 시행별 피드백은 0.3초 이내 최소한으로 (지침 4-6)
        // FlankerRenderer(게임3)와 동일하게: 정답류가 아니면(miss/anticipatory/multiple_response 포함)
        // 전부 오답 피드백으로 표시해 "이번 게 맞았는지"가 항상 분명하게 보이도록 한다.
        const good = row.responseType === 'correct' || row.responseType === 'no_response_correct';
        const key = good ? 'effect_good' : 'effect_miss';
        if (!this.scene.textures.exists(key)) return;

        // 피드백 위치를 자극 카드 좌표와 겹치지 않게 위로 띄운다.
        // TrialRunner가 같은 프레임에 피드백→다음 자극을 연달아 그리기 때문에, 같은 좌표면
        // 방금 나온 새 자극 위에 피드백 이미지가 그대로 덮여버린다(FlankerRenderer는 이미 위치를 분리해둠).
        const pos = this.getStimulusPos();
        // 게임 C(FlankerRenderer)와 동일한 이미지 피드백 + 페이드/스케일 애니메이션
        const fx = this.scene.add.image(pos.x, pos.y - 300, key)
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

    private pop(obj: Phaser.GameObjects.GameObject & { setScale?: (s: number) => any }): void {
        (obj as any).setScale?.(0.8);
        this.scene.tweens.add({ targets: obj, scale: 1, duration: 120, ease: 'Back.easeOut' });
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
        this.bgImage = null;
        this.thresholdLine.destroy();
        super.destroy();
    }
}
