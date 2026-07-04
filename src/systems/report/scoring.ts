import type { TaskType, TrialLogRow } from '../trial/types';
import { computeStats } from '../trial/TrialLogger';

/** 개발팀용 명세 22. 계산 기준값 — 하드코딩하지 않고 config로 관리 */
export const scoringConfig = {
    configVersion: 'attention_cat_mvp_v0.1',
    balancedRangeThreshold: 5,
    rtCvMin: 0.15,
    rtCvMax: 0.45,
    rtCostMax: 500,
    errorCostMax: 50,
};

export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

/** 명세 8-2: RT 안정성 점수. RT_CV null이면 기본값 50 */
export function rtStabilityScore(rtCv: number | null): number {
    if (rtCv === null) return 50;
    const { rtCvMin, rtCvMax } = scoringConfig;
    const cvScore = clamp(100 * (rtCv - rtCvMin) / (rtCvMax - rtCvMin), 0, 100);
    return 100 - cvScore;
}

// ── 게임별 raw metric + 기능 점수 (명세 9/16) ────────────────────────────────

export interface SelectiveRawMetrics {
    target_correct_rate: number;
    target_miss_rate: number;
    non_target_false_alarm_rate: number;
    rt_mean: number | null;
    rt_sd: number | null;
    rt_cv: number | null;
    rt_stability_score: number;
}

export interface InhibitionRawMetrics {
    go_correct_rate: number;
    nogo_false_alarm_rate: number;
    anticipatory_rate: number;
    rt_mean: number | null;
    rt_sd: number | null;
    rt_cv: number | null;
    rt_stability_score: number;
}

export interface InterferenceRawMetrics {
    congruent_correct_rate: number;
    incongruent_correct_rate: number;
    incongruent_error_rate: number;
    congruent_error_rate: number;
    congruent_rt_mean: number | null;
    incongruent_rt_mean: number | null;
    rt_cost: number | null;
    rt_cost_score: number;
    error_cost: number;
    error_cost_score: number;
    /** 불일치 trial 3개 미만 — v1 간소식 사용 플래그 */
    insufficient_incongruent_trials: boolean;
}

export type GameRawMetrics = SelectiveRawMetrics | InhibitionRawMetrics | InterferenceRawMetrics;

/** 명세 9-1: SelectiveScore */
export function computeSelectiveScore(rows: TrialLogRow[]): { score: number; raw: SelectiveRawMetrics } {
    const s = computeStats(rows);
    const stability = rtStabilityScore(s.rtCv);
    const score =
        0.50 * s.correctRate +
        0.20 * (100 - s.missRate) +
        0.20 * (100 - s.falseAlarmRate) +
        0.10 * stability;
    return {
        score: clamp(score, 0, 100),
        raw: {
            target_correct_rate: s.correctRate,
            target_miss_rate: s.missRate,
            non_target_false_alarm_rate: s.falseAlarmRate,
            rt_mean: s.rtMeanMs, rt_sd: s.rtSdMs, rt_cv: s.rtCv,
            rt_stability_score: stability,
        },
    };
}

/** 명세 9-2: InhibitionScore — 핵심은 "멈춰야 할 때 멈추기", No-Go 오반응률 최대 가중 */
export function computeInhibitionScore(rows: TrialLogRow[]): { score: number; raw: InhibitionRawMetrics } {
    const s = computeStats(rows);
    const stability = rtStabilityScore(s.rtCv);
    const score =
        0.50 * (100 - s.falseAlarmRate) +
        0.20 * s.correctRate +
        0.20 * (100 - s.anticipatoryRate) +
        0.10 * stability;
    return {
        score: clamp(score, 0, 100),
        raw: {
            go_correct_rate: s.correctRate,
            nogo_false_alarm_rate: s.falseAlarmRate,
            anticipatory_rate: s.anticipatoryRate,
            rt_mean: s.rtMeanMs, rt_sd: s.rtSdMs, rt_cv: s.rtCv,
            rt_stability_score: stability,
        },
    };
}

/** 명세 9-3: InterferenceScore — 일치/불일치 조건 분리, 간섭비용 포함 */
export function computeInterferenceScore(rows: TrialLogRow[]): { score: number; raw: InterferenceRawMetrics } {
    const congruent = rows.filter(r => r.congruency === 'congruent');
    const incongruent = rows.filter(r => r.congruency === 'incongruent');
    const cs = computeStats(congruent);
    const is = computeStats(incongruent);

    const congruentErrorRate = congruent.length ? 100 - cs.correctRate : 0;
    const incongruentErrorRate = incongruent.length ? 100 - is.correctRate : 0;

    const insufficient = incongruent.length < 3;

    // 간섭비용 (정반응 RT 기준) — 어느 한쪽 RT가 없으면 null
    const rtCost = (cs.rtMeanMs !== null && is.rtMeanMs !== null) ? is.rtMeanMs - cs.rtMeanMs : null;
    const rtCostScore = rtCost !== null ? clamp(100 * rtCost / scoringConfig.rtCostMax, 0, 100) : 0;
    const errorCost = incongruentErrorRate - congruentErrorRate;
    const errorCostScore = clamp(100 * errorCost / scoringConfig.errorCostMax, 0, 100);

    // 불일치 trial 부족 시 v1 간소화 계산식 (명세 9-3/18-2)
    const score = insufficient
        ? 0.60 * is.correctRate + 0.40 * (100 - incongruentErrorRate)
        : 0.40 * is.correctRate +
          0.20 * (100 - incongruentErrorRate) +
          0.20 * (100 - rtCostScore) +
          0.20 * (100 - errorCostScore);

    return {
        score: clamp(score, 0, 100),
        raw: {
            congruent_correct_rate: cs.correctRate,
            incongruent_correct_rate: is.correctRate,
            incongruent_error_rate: incongruentErrorRate,
            congruent_error_rate: congruentErrorRate,
            congruent_rt_mean: cs.rtMeanMs,
            incongruent_rt_mean: is.rtMeanMs,
            rt_cost: rtCost,
            rt_cost_score: rtCostScore,
            error_cost: errorCost,
            error_cost_score: errorCostScore,
            insufficient_incongruent_trials: insufficient,
        },
    };
}

export function computeGameScore(taskType: TaskType, rows: TrialLogRow[]): { score: number; raw: GameRawMetrics } {
    switch (taskType) {
        case 'selective':    return computeSelectiveScore(rows);
        case 'inhibition':   return computeInhibitionScore(rows);
        case 'interference': return computeInterferenceScore(rows);
    }
}
