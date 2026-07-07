import type { BlockStats, GamePhase, TrialLogRow } from './types';

/** 개발팀용 명세 7. 공통 지표 계산식 — 비율은 0~100(%), 분모 0이면 0 */
export function computeStats(rows: TrialLogRow[]): BlockStats {
    const total = rows.length;
    const count = (t: TrialLogRow['responseType']) => rows.filter(r => r.responseType === t).length;

    const correct = count('correct');
    const miss = count('miss');
    const falseAlarm = count('false_alarm');
    const wrongMovement = count('wrong_movement');
    const anticipatory = count('anticipatory');
    const multipleResponse = count('multiple_response');
    const noResponseCorrect = count('no_response_correct');

    const actionTrials = rows.filter(r => r.expectedResponse !== 'WITHHOLD').length;
    const withholdTrials = total - actionTrials;
    const totalResponses = rows.filter(r => r.actualResponse !== null).length;

    // 정반응 RT만 사용, 정반응 3개 미만이면 RT 지표 계산하지 않음 (명세 7-7)
    const rts = rows
        .filter(r => r.responseType === 'correct' && r.reactionTimeMs !== null)
        .map(r => r.reactionTimeMs!);

    let rtMeanMs: number | null = null;
    let rtSdMs: number | null = null;
    let rtCv: number | null = null;
    if (rts.length >= 3) {
        rtMeanMs = rts.reduce((a, b) => a + b, 0) / rts.length;
        const variance = rts.reduce((a, b) => a + (b - rtMeanMs!) ** 2, 0) / rts.length;
        rtSdMs = Math.sqrt(variance);
        rtCv = rtMeanMs > 0 ? rtSdMs / rtMeanMs : null;
    }

    const trackingLostCount = rows.filter(r => r.trackingLost).length;

    const pct = (n: number, d: number) => (d > 0 ? (n / d) * 100 : 0);
    return {
        totalTrials: total,
        actionTrials, withholdTrials,
        correct, miss, falseAlarm, wrongMovement, anticipatory, multipleResponse, noResponseCorrect,
        totalResponses,
        correctRate: pct(correct, actionTrials),
        missRate: pct(miss, actionTrials),
        falseAlarmRate: pct(falseAlarm, withholdTrials),
        anticipatoryRate: pct(anticipatory, totalResponses),
        rtMeanMs, rtSdMs, rtCv,
        trackingLostCount,
        trackingFailRate: pct(trackingLostCount, total),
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

    /** 지침 3-7 초반/후반 비교용 */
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
