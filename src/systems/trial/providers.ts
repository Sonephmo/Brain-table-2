import type { StimulusDef } from './types';
import type { StimulusPool } from '../../config/types';
import { ConstrainedDrawer } from '../../utils/randomDraw';

export interface IStimulusProvider {
    next(trialIndex: number): StimulusDef;
}

/**
 * 사전/사후 측정용 — 손으로 작성한 고정 시퀀스를 문자 그대로 재생.
 * 사전과 사후가 완전히 동일한 조건이어야 유효한 전후 비교가 가능하다.
 */
export class FixedScriptProvider implements IStimulusProvider {
    private script: string[];
    private byId: Map<string, StimulusDef>;

    constructor(script: string[], items: StimulusDef[]) {
        this.script = script;
        this.byId = new Map(items.map(it => [it.id, it]));
        for (const id of script) {
            if (!this.byId.has(id)) {
                throw new Error(`[FixedScriptProvider] fixedScript의 id '${id}'가 pool.items에 없습니다`);
            }
        }
    }

    next(trialIndex: number): StimulusDef {
        const id = this.script[trialIndex % this.script.length];
        return this.byId.get(id)!;
    }
}

/**
 * 본 훈련용 — 비율 밴드 유지 + 동일자극 연속제한을 만족하는 제약된 랜덤 추출.
 */
export class RandomPoolProvider implements IStimulusProvider {
    private drawer: ConstrainedDrawer<StimulusDef>;

    constructor(pool: StimulusPool, totalTrials: number, rng: () => number = Math.random) {
        this.drawer = new ConstrainedDrawer(pool.items, {
            totalTrials,
            ratioGroupIds: pool.ratioGroupIds,
            ratioMin: pool.ratioMin,
            ratioMax: pool.ratioMax,
            maxRepeatRun: pool.maxRepeatRun,
        }, rng);
    }

    next(_trialIndex: number): StimulusDef {
        return this.drawer.next();
    }
}
