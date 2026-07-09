import type { TaskType, TrialLogRow } from '../trial/types';
import { computeStats } from '../trial/TrialLogger';
import { computeGameScore, scoringConfig, type GameRawMetrics } from './scoring';
import { computeTypeResult, DISCLAIMER, type ScoreProfile, type TypeResult } from './typing';

export type ResultQuality = 'good' | 'caution' | 'low';

/** 게임 전체에서 사용된 판정 모드 요약 — 도중에 1/2키로 전환했으면 'mixed' */
export type InputModeSummary = 'gesture' | 'zone' | 'mixed';

function summarizeInputMode(log: TrialLogRow[]): InputModeSummary {
    const modes = new Set(log.map(r => r.inputMode));
    if (modes.size > 1) return 'mixed';
    return (modes.values().next().value as InputModeSummary | undefined) ?? 'gesture';
}

/** 명세 3-7: 초반/후반 수행 비교 — "지속주의력"이 시간이 지나도 유지되는지 보기 위한 지표.
 *  전체 로그(사전~사후 전 구간)에서 blockPosition이 'early'인 시행 vs 'late'인 시행을 비교한다. */
export interface EarlyLateStats {
    earlyCorrectRate: number;
    lateCorrectRate: number;
    earlyFalseAlarmRate: number;
    lateFalseAlarmRate: number;
    earlyRtCv: number | null;
    lateRtCv: number | null;
    /** 초반 정반응률 - 후반 정반응률. 양수면 시간이 지날수록 수행이 떨어졌다는 뜻 */
    lateDeclineRate: number;
}

/** 게임 1개 종료 시 산출되는 단위 결과 */
export interface GameResult {
    gameId: TaskType;
    /** 로그인 계정의 닉네임 — 로컬/Supabase 저장 시 사람이 알아보기 쉽게 함께 남긴다 */
    nickname: string;
    /** 이 게임에서 사용된 판정 모드 (gesture=동작인식 / zone=구역판정 / mixed=도중 전환) */
    inputMode: InputModeSummary;
    score: number;
    raw: GameRawMetrics;
    highestLevelReached: number;
    /** 연구용 구간별 점수 (명세 10-2) — MVP 화면엔 노출하지 않음 */
    preScore: number;
    trainingScore: number;
    postScore: number;
    changeScore: number;
    /** 명세 3-7 — 연구/QA용, MVP 화면엔 노출하지 않음 */
    earlyLate: EarlyLateStats;
    log: TrialLogRow[];
}

/** 3개 게임 완주 후 최종 결과 리포트 (명세 15/16 JSON 규격) */
export interface FinalReport {
    participant_id: string;
    nickname: string;
    session_id: string;
    config_version: string;
    scores: {
        selective_score: number;
        inhibition_score: number;
        interference_score: number;
    };
    score_profile: ScoreProfile;
    type_result: TypeResult;
    raw_metrics: Partial<Record<TaskType, GameRawMetrics>>;
    result_quality: ResultQuality;
    disclaimer: string;
    game_results: {
        game_id: TaskType;
        input_mode: InputModeSummary;
        highest_level_reached: number;
        pre_score: number;
        training_score: number;
        post_score: number;
        change_score: number;
        early_late: EarlyLateStats;
    }[];
    trial_log: TrialLogRow[];
}

/** 명세 3-7: 전체 로그에서 초반(early) vs 후반(late) 시행을 비교 */
function computeEarlyLateStats(log: TrialLogRow[]): EarlyLateStats {
    const early = computeStats(log.filter(r => r.blockPosition === 'early'));
    const late = computeStats(log.filter(r => r.blockPosition === 'late'));
    return {
        earlyCorrectRate: early.correctRate,
        lateCorrectRate: late.correctRate,
        earlyFalseAlarmRate: early.falseAlarmRate,
        lateFalseAlarmRate: late.falseAlarmRate,
        earlyRtCv: early.rtCv,
        lateRtCv: late.rtCv,
        lateDeclineRate: early.correctRate - late.correctRate,
    };
}

/** 한 게임의 로그로 GameResult 생성 — 유형 점수는 전체 블록 로그 사용 (명세 10-1) */
export function buildGameResult(
    gameId: TaskType,
    log: TrialLogRow[],
    highestLevelReached: number,
    nickname: string,
): GameResult {
    const { score, raw } = computeGameScore(gameId, log);

    // 연구용: 사전/훈련/사후 구간별 동일 계산식 적용 (명세 10-2)
    const preScore = computeGameScore(gameId, log.filter(r => r.blockId === 'pre')).score;
    const postScore = computeGameScore(gameId, log.filter(r => r.blockId === 'post')).score;
    const trainingScore = computeGameScore(gameId, log.filter(r => r.blockId.startsWith('train'))).score;

    return {
        gameId, nickname, score, raw, highestLevelReached,
        inputMode: summarizeInputMode(log),
        preScore, trainingScore, postScore,
        changeScore: postScore - preScore,
        earlyLate: computeEarlyLateStats(log),
        log,
    };
}

/** 3개 게임 결과를 모아 최종 유형 리포트 생성 */
export function buildFinalReport(
    ids: { participantId: string; sessionId: string; nickname: string },
    results: Record<TaskType, GameResult>,
): FinalReport {
    const scores: Record<TaskType, number> = {
        selective: results.selective.score,
        inhibition: results.inhibition.score,
        interference: results.interference.score,
    };
    const { profile, result } = computeTypeResult(scores);

    const round1 = (v: number) => Math.round(v * 10) / 10;

    // 명세 18-5/19: 동작 인식 실패율로 결과 신뢰도 판정 (전체 3게임 로그 기준)
    const allRows = (Object.values(results) as GameResult[]).flatMap(g => g.log);
    const trackingFailRate = computeStats(allRows).trackingFailRate;
    const result_quality: ResultQuality =
        trackingFailRate >= 20 ? 'low' : trackingFailRate >= 10 ? 'caution' : 'good';

    return {
        participant_id: ids.participantId,
        nickname: ids.nickname,
        session_id: ids.sessionId,
        config_version: scoringConfig.configVersion,
        scores: {
            selective_score: round1(scores.selective),
            inhibition_score: round1(scores.inhibition),
            interference_score: round1(scores.interference),
        },
        score_profile: {
            ...profile,
            max_score: round1(profile.max_score),
            mid_score: round1(profile.mid_score),
            min_score: round1(profile.min_score),
            range: round1(profile.range),
        },
        type_result: result,
        raw_metrics: {
            selective: results.selective.raw,
            inhibition: results.inhibition.raw,
            interference: results.interference.raw,
        },
        result_quality,
        disclaimer: DISCLAIMER,
        game_results: (Object.values(results) as GameResult[]).map(g => ({
            game_id: g.gameId,
            input_mode: g.inputMode,
            highest_level_reached: g.highestLevelReached,
            pre_score: round1(g.preScore),
            training_score: round1(g.trainingScore),
            post_score: round1(g.postScore),
            change_score: round1(g.changeScore),
            early_late: g.earlyLate,
        })),
        trial_log: allRows,
    };
}
