import type { GestureEvent } from '../../input/gestures/types';

export type GamePhase = 'PRE_MEASURE' | 'TRAIN_1' | 'TRAIN_2' | 'TRAIN_3' | 'POST_MEASURE';

/** CAT 하위기능 매핑 — 지침 5. 개발 우선순위 */
export type TaskType = 'SIMPLE_SELECT' | 'GO_NOGO' | 'INTERFERENCE';

/** 트라이얼의 기대 반응: 제스처 하나 또는 억제(반응하지 않기) */
export type ResponseAction = GestureEvent | 'WITHHOLD';

/**
 * 지침 3-2 response_type: 정반응 / 누락 / 오반응 / 예측반응 / 다중반응
 * - COMMISSION: 억제 실패(비목표/금지자극에 반응) 또는 잘못된 제스처
 * - ANTICIPATORY: 정반응이지만 RT ≤ 200ms (성급 반응)
 * - MULTIPLE: 한 윈도우에서 2회 이상 반응 (첫 반응은 정반응이었던 경우)
 */
export type ResponseType = 'CORRECT' | 'OMISSION' | 'COMMISSION' | 'ANTICIPATORY' | 'MULTIPLE';

export type TargetStatus = 'TARGET' | 'NON_TARGET' | 'GO' | 'NO_GO' | 'DIRECTION';

/** 간섭선택주의(게임3) 전용 — 나머지 게임은 'NA' */
export type Congruency = 'CONGRUENT' | 'INCONGRUENT' | 'NA';

/** 지침 3-7 초반/중반/후반 수행 비교용 */
export type BlockPosition = 'EARLY' | 'MID' | 'LATE';

export type Direction = 'up' | 'down' | 'left' | 'right';

// ── 자극 정의 ────────────────────────────────────────────────────────────────

/** 게임1(장난치기)/게임2(햇살 명당) 공용 단일 자극 */
export interface SimpleStimulusDef {
    kind: 'SIMPLE';
    id: string;
    assetKey: string;
    targetStatus: 'TARGET' | 'NON_TARGET' | 'GO' | 'NO_GO';
    expectedResponse: ResponseAction;
}

/** 게임3(사냥하기) 플랭커 자극 — 쥐 5마리 배열 */
export interface DirectionArrayStimulusDef {
    kind: 'DIRECTION_ARRAY';
    id: string;
    centerDirection: Direction;
    /** 좌2 + 우2, 길이 4 */
    flankerDirections: Direction[];
    expectedResponse: ResponseAction;
}

export type StimulusDef = SimpleStimulusDef | DirectionArrayStimulusDef;

export function targetStatusOf(s: StimulusDef): TargetStatus {
    return s.kind === 'DIRECTION_ARRAY' ? 'DIRECTION' : s.targetStatus;
}

export function congruencyOf(s: StimulusDef): Congruency {
    if (s.kind !== 'DIRECTION_ARRAY') return 'NA';
    return s.flankerDirections.every(d => d === s.centerDirection) ? 'CONGRUENT' : 'INCONGRUENT';
}

// ── 시행 단위 로그 (지침 3-2 필수 항목 전체) ─────────────────────────────────

export interface TrialLogRow {
    participantId: string;
    sessionId: string;
    gameId: string;
    taskType: TaskType;
    phase: GamePhase;          // block_id
    blockPosition: BlockPosition;
    difficultyLevel: number;
    trialIndex: number;        // trial_id (구간 내 0-based)
    stimulusId: string;
    targetStatus: TargetStatus;
    congruency: Congruency;
    expectedResponse: ResponseAction;
    actualResponse: GestureEvent | 'NONE';  // movement_type
    responseType: ResponseType;
    responseCount: number;     // 다중반응 감지용 (윈도우 내 제스처 수)
    stimulusOnsetMs: number;   // 세션 시작 기준 경과시간
    reactionTimeMs: number | null;
}

// ── 블록(구간) 통계 — 적응형 난이도 판정 + 리포트 산출 입력 ─────────────────

export interface BlockStats {
    totalTrials: number;
    correct: number;
    omission: number;
    commission: number;
    anticipatory: number;
    multiple: number;
    correctRate: number;
    omissionRate: number;
    commissionRate: number;
    anticipatoryRate: number;
    /** 정반응 RT만 사용 (CAT 정반응시간 기준) */
    meanRtMs: number | null;
    rtSdMs: number | null;
    /** 변동계수(CV) = SD / mean — 집중 안정성 지표 */
    rtCv: number | null;
}
