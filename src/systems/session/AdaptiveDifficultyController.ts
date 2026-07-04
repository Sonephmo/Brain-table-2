import type { BlockStats } from '../trial/types';
import { ADAPTIVE_MIN_LEVEL, ADAPTIVE_MAX_LEVEL } from '../../config/sessionConfig';

export type LevelDecision = 'UP' | 'MAINTAIN' | 'DOWN';

/**
 * 개발팀용 명세 17. 난이도 조절 알고리즘:
 *
 *   if CorrectRate >= 85 and FalseAlarmRate <= 10: Level Up
 *   elif CorrectRate >= 70: Maintain
 *   else: Level Down (min 1로 clamp)
 *
 *   추가 보정: MissRate >= 25 or FalseAlarmRate >= 20 or RT_CV >= 0.45 → 상향 보류(유지)
 *   단, CorrectRate < 70이면 하향 가능
 */
export class AdaptiveDifficultyController {
    private minLevel: number;
    private maxLevel: number;

    constructor(minLevel = ADAPTIVE_MIN_LEVEL, maxLevel = ADAPTIVE_MAX_LEVEL) {
        this.minLevel = minLevel;
        this.maxLevel = maxLevel;
    }

    evaluateBlock(stats: BlockStats): LevelDecision {
        if (stats.totalTrials === 0) return 'MAINTAIN';

        if (stats.correctRate < 70) return 'DOWN';

        const unstable =
            stats.missRate >= 25 ||
            stats.falseAlarmRate >= 20 ||
            (stats.rtCv !== null && stats.rtCv >= 0.45);

        if (!unstable && stats.correctRate >= 85 && stats.falseAlarmRate <= 10) return 'UP';
        return 'MAINTAIN';
    }

    applyDecision(currentLevel: number, decision: LevelDecision): number {
        const next = decision === 'UP' ? currentLevel + 1
                   : decision === 'DOWN' ? currentLevel - 1
                   : currentLevel;
        return Math.max(this.minLevel, Math.min(this.maxLevel, next));
    }
}
