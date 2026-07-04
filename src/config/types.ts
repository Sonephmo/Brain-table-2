import type { StimulusDef, TaskType } from '../systems/trial/types';

/** 레벨별 자극 pool — 비율 밴드와 연속반복 제한 포함 */
export interface StimulusPool {
    items: StimulusDef[];
    /** 비율 밴드가 적용되는 자극 id 집합 (게임1: 목표, 게임2: No-Go, 게임3: 불일치) */
    ratioGroupIds: string[];
    ratioMin: number;
    ratioMax: number;
    maxRepeatRun: number;
}

export interface LevelStimulusConfig {
    /** 0 = 사전/사후 측정 기준(고정 스크립트), 1~3 = 본 훈련 사다리 */
    level: number;
    pool: StimulusPool;
    /**
     * level 0 전용 — 사전/사후 측정에서 문자 그대로 동일하게 재생되는
     * TRIALS_PER_PHASE(20)개 자극 id의 고정 시퀀스
     */
    fixedScript?: string[];
    /** 자극 크기는 전 레벨 동일해야 함 (지침: 크기·명도·대비 일정) — background만 변경 가능 */
    visual: { stimulusSize: number; background: string };
}

export interface GameConfigV2 {
    /** 개발팀용 명세 game_id: selective | inhibition | interference */
    gameId: TaskType;
    title: string;
    subtitle: string;
    basePose: 'hands_up_loose' | 'hands_chest';
    /** 이 게임에서 사용하는 액션 제스처 안내 문구 */
    gestureGuide: string;
    /** index = level (0~3) */
    levels: LevelStimulusConfig[];
}

/**
 * 개발모드 가드 — "자극의 크기·명도·대비는 전 단계 동일 유지" 규칙을
 * config 작성 시점에 자동 검증한다. PreloadScene에서 호출.
 */
export function assertVisualConsistency(config: GameConfigV2): void {
    const base = config.levels[0]?.visual.stimulusSize;
    for (const lv of config.levels) {
        if (lv.visual.stimulusSize !== base) {
            console.error(
                `[assertVisualConsistency] ${config.gameId} level ${lv.level}: ` +
                `stimulusSize ${lv.visual.stimulusSize} ≠ level 0 기준 ${base} — ` +
                `자극 크기는 전 레벨에서 동일해야 합니다 (배경만 변경 가능)`,
            );
        }
    }
}
