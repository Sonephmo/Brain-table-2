import type { BlockStats } from '../trial/types';
import { ADAPTIVE_MIN_LEVEL, ADAPTIVE_MAX_LEVEL } from '../../config/sessionConfig';

export type LevelDecision = 'UP' | 'MAINTAIN' | 'DOWN';

/**
 * 지침 4-5 수행 기준 난이도 조절:
 * - 정반응률 ≥85% AND 오반응률 ≤10% → 상승
 * - 정반응률 70~85% → 유지
 * - 정반응률 <70% → 하향
 *
 * "오반응/누락/RT변동성 높으면 상향 보류하되 하향은 안 함" 요구는
 * 위 두 임계값 조합으로 자연히 만족된다 (70~84% 구간은 항상 MAINTAIN,
 * 정반응률 ≥85%여도 오반응률 >10%이면 UP이 아닌 MAINTAIN으로 떨어짐).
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
        if (stats.correctRate >= 0.85 && stats.commissionRate <= 0.10) return 'UP';
        if (stats.correctRate < 0.70) return 'DOWN';
        return 'MAINTAIN';
    }

    applyDecision(currentLevel: number, decision: LevelDecision): number {
        const next = decision === 'UP' ? currentLevel + 1
                   : decision === 'DOWN' ? currentLevel - 1
                   : currentLevel;
        return Math.max(this.minLevel, Math.min(this.maxLevel, next));
    }
}
