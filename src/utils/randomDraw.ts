/**
 * 비율 밴드 + 연속반복 제한을 만족하는 제약된 랜덤 추출기.
 *
 * - ratioGroupIds에 속한 자극(목표/No-Go/불일치 등)의 최종 출현 수가
 *   [ceil(min*N), floor(max*N)] 범위에 반드시 들어가도록 남은 횟수 기준으로 강제/차단한다.
 * - 같은 id가 maxRepeatRun회를 초과해 연속 등장하지 않도록 한다.
 */
export interface DrawConstraints {
    totalTrials: number;
    ratioGroupIds: string[];
    ratioMin: number;
    ratioMax: number;
    maxRepeatRun: number;
}

export class ConstrainedDrawer<T extends { id: string }> {
    private items: T[];
    private groupIds: Set<string>;
    private minCount: number;
    private maxCount: number;
    private maxRepeatRun: number;
    private totalTrials: number;
    private rng: () => number;

    private drawn = 0;
    private groupDrawn = 0;
    private lastId: string | null = null;
    private runLength = 0;

    constructor(items: T[], constraints: DrawConstraints, rng: () => number = Math.random) {
        this.items = items;
        this.groupIds = new Set(constraints.ratioGroupIds);
        this.totalTrials = constraints.totalTrials;
        this.minCount = Math.ceil(constraints.ratioMin * constraints.totalTrials);
        this.maxCount = Math.floor(constraints.ratioMax * constraints.totalTrials);
        this.maxRepeatRun = constraints.maxRepeatRun;
        this.rng = rng;
    }

    next(): T {
        const remaining = this.totalTrials - this.drawn;
        const needGroup = this.minCount - this.groupDrawn;

        let useGroup: boolean;
        if (needGroup >= remaining) {
            useGroup = true;             // 남은 전부를 group으로 채워야 최소 비율 달성
        } else if (this.groupDrawn >= this.maxCount) {
            useGroup = false;            // 최대 비율 도달 — group 금지
        } else {
            const targetRatio = (this.minCount + this.maxCount) / 2 / this.totalTrials;
            useGroup = this.rng() < targetRatio;
        }

        const pick = (fromGroup: boolean): T | null => {
            let pool = this.items.filter(it => this.groupIds.has(it.id) === fromGroup);
            // 연속반복 제한: 직전 id가 한계에 도달했으면 그 id 제외
            if (this.lastId !== null && this.runLength >= this.maxRepeatRun) {
                pool = pool.filter(it => it.id !== this.lastId);
            }
            if (pool.length === 0) return null;
            return pool[Math.floor(this.rng() * pool.length)];
        };

        // 1순위: 의도한 그룹에서 → 2순위: 반대 그룹(비율 강제 중이 아닐 때만) → 3순위: 아무거나
        let item = pick(useGroup);
        if (!item && needGroup < remaining && this.groupDrawn < this.maxCount) item = pick(!useGroup);
        if (!item) {
            const anyPool = this.items.filter(it => it.id !== this.lastId);
            item = anyPool.length ? anyPool[Math.floor(this.rng() * anyPool.length)] : this.items[0];
        }

        if (item.id === this.lastId) this.runLength++;
        else { this.lastId = item.id; this.runLength = 1; }

        this.drawn++;
        if (this.groupIds.has(item.id)) this.groupDrawn++;
        return item;
    }
}
