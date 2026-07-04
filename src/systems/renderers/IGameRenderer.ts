import type Phaser from 'phaser';
import type { StimulusDef, TrialLogRow } from '../trial/types';
import type { GameConfigV2 } from '../../config/types';

/**
 * 게임별 자극 렌더링 전략 — 트라이얼 엔진/세션 로직은 공유하고
 * 화면에 자극을 그리는 방식만 게임마다 다르다.
 */
export interface IGameRenderer {
    create(): void;
    /** 레벨(난이도) 변경 시 배경 교체 — 자극 크기/명도/대비는 불변 */
    setLevel(level: number): void;
    showStimulus(stimulus: StimulusDef): void;
    /** 시행별 피드백 — 0.3초 이내, 과한 이펙트 금지 (지침 4-6) */
    showFeedback(row: TrialLogRow): void;
    destroy(): void;
}

export abstract class BaseRenderer implements IGameRenderer {
    protected scene: Phaser.Scene;
    protected config: GameConfigV2;
    protected owned: Phaser.GameObjects.GameObject[] = [];

    constructor(scene: Phaser.Scene, config: GameConfigV2) {
        this.scene = scene;
        this.config = config;
    }

    abstract create(): void;
    abstract setLevel(level: number): void;
    abstract showStimulus(stimulus: StimulusDef): void;
    abstract showFeedback(row: TrialLogRow): void;

    protected keep<T extends Phaser.GameObjects.GameObject>(obj: T): T {
        this.owned.push(obj);
        return obj;
    }

    destroy(): void {
        for (const obj of this.owned) {
            this.scene.tweens.killTweensOf(obj);
            obj.destroy();
        }
        this.owned = [];
    }
}
