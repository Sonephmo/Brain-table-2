import type { TaskType, TrialLogRow } from '../trial/types';
import { computeGameScore, scoringConfig, type GameRawMetrics } from './scoring';
import { computeTypeResult, DISCLAIMER, type ScoreProfile, type TypeResult } from './typing';

export type ResultQuality = 'good' | 'caution' | 'low';

/** 게임 1개 종료 시 산출되는 단위 결과 */
export interface GameResult {
    gameId: TaskType;
    score: number;
    raw: GameRawMetrics;
    highestLevelReached: number;
    /** 연구용 구간별 점수 (명세 10-2) — MVP 화면엔 노출하지 않음 */
    preScore: number;
    trainingScore: number;
    postScore: number;
    changeScore: number;
    log: TrialLogRow[];
}

/** 3개 게임 완주 후 최종 결과 리포트 (명세 15/16 JSON 규격) */
export interface FinalReport {
    participant_id: string;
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
        highest_level_reached: number;
        pre_score: number;
        training_score: number;
        post_score: number;
        change_score: number;
    }[];
    trial_log: TrialLogRow[];
}

/** 한 게임의 로그로 GameResult 생성 — 유형 점수는 전체 블록 로그 사용 (명세 10-1) */
export function buildGameResult(
    gameId: TaskType,
    log: TrialLogRow[],
    highestLevelReached: number,
): GameResult {
    const { score, raw } = computeGameScore(gameId, log);

    // 연구용: 사전/훈련/사후 구간별 동일 계산식 적용 (명세 10-2)
    const preScore = computeGameScore(gameId, log.filter(r => r.blockId === 'pre')).score;
    const postScore = computeGameScore(gameId, log.filter(r => r.blockId === 'post')).score;
    const trainingScore = computeGameScore(gameId, log.filter(r => r.blockId.startsWith('train'))).score;

    return {
        gameId, score, raw, highestLevelReached,
        preScore, trainingScore, postScore,
        changeScore: postScore - preScore,
        log,
    };
}

/** 3개 게임 결과를 모아 최종 유형 리포트 생성 */
export function buildFinalReport(
    ids: { participantId: string; sessionId: string },
    results: Record<TaskType, GameResult>,
): FinalReport {
    const scores: Record<TaskType, number> = {
        selective: results.selective.score,
        inhibition: results.inhibition.score,
        interference: results.interference.score,
    };
    const { profile, result } = computeTypeResult(scores);

    const round1 = (v: number) => Math.round(v * 10) / 10;

    return {
        participant_id: ids.participantId,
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
        // TODO: 동작 인식 실패율(tracking_fail_rate) 집계 연결 시 caution/low 판정 추가 (명세 18-5/19)
        result_quality: 'good',
        disclaimer: DISCLAIMER,
        game_results: (Object.values(results) as GameResult[]).map(g => ({
            game_id: g.gameId,
            highest_level_reached: g.highestLevelReached,
            pre_score: round1(g.preScore),
            training_score: round1(g.trainingScore),
            post_score: round1(g.postScore),
            change_score: round1(g.changeScore),
        })),
        trial_log: (Object.values(results) as GameResult[]).flatMap(g => g.log),
    };
}
