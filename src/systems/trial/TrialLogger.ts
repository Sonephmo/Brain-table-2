import type { BlockStats, GamePhase, TrialLogRow } from './types';

function computeStats(rows: TrialLogRow[]): BlockStats {
    const total = rows.length;
    const count = (t: TrialLogRow['responseType']) => rows.filter(r => r.responseType === t).length;

    const correct = count('CORRECT');
    const omission = count('OMISSION');
    const commission = count('COMMISSION');
    const anticipatory = count('ANTICIPATORY');
    const multiple = count('MULTIPLE');

    // 정반응 RT만 사용 (CAT 정반응시간 평균/표준편차 기준)
    const rts = rows
        .filter(r => r.responseType === 'CORRECT' && r.reactionTimeMs !== null)
        .map(r => r.reactionTimeMs!) ;

    let meanRtMs: number | null = null;
    let rtSdMs: number | null = null;
    let rtCv: number | null = null;
    if (rts.length > 0) {
        meanRtMs = rts.reduce((a, b) => a + b, 0) / rts.length;
        const variance = rts.reduce((a, b) => a + (b - meanRtMs!) ** 2, 0) / rts.length;
        rtSdMs = Math.sqrt(variance);
        rtCv = meanRtMs > 0 ? rtSdMs / meanRtMs : null;
    }

    const rate = (n: number) => (total > 0 ? n / total : 0);
    return {
        totalTrials: total,
        correct, omission, commission, anticipatory, multiple,
        correctRate: rate(correct),
        omissionRate: rate(omission),
        commissionRate: rate(commission),
        anticipatoryRate: rate(anticipatory),
        meanRtMs, rtSdMs, rtCv,
    };
}

/** 시행 단위 로그 누적 + 구간별 통계 집계 (적응형 난이도/리포트의 공통 입력) */
export class TrialLogger {
    private rows: TrialLogRow[] = [];

    logTrial(row: TrialLogRow): void {
        this.rows.push(row);
    }

    getPhaseStats(phase: GamePhase): BlockStats {
        return computeStats(this.rows.filter(r => r.phase === phase));
    }

    /** 지침 3-7 초반/후반 비교용 — 특정 구간의 위치별 통계 */
    getPositionStats(phase: GamePhase, position: TrialLogRow['blockPosition']): BlockStats {
        return computeStats(this.rows.filter(r => r.phase === phase && r.blockPosition === position));
    }

    getFullLog(): TrialLogRow[] {
        return [...this.rows];
    }

    reset(): void {
        this.rows = [];
    }
}
