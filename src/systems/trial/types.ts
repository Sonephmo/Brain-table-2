import type { GestureEvent } from '../../input/gestures/types';

export type GamePhase = 'PRE_MEASURE' | 'TRAIN_1' | 'TRAIN_2' | 'TRAIN_3' | 'POST_MEASURE';

/** 개발팀용 명세 block_id 문자열 (로그/JSON 출력용) */
export const PHASE_TO_BLOCK_ID: Record<GamePhase, string> = {
    PRE_MEASURE: 'pre',
    TRAIN_1: 'train_1',
    TRAIN_2: 'train_2',
    TRAIN_3: 'train_3',
    POST_MEASURE: 'post',
};

/** CAT 하위기능 매핑 — 개발팀용 명세 game_id */
export type TaskType = 'selective' | 'inhibition' | 'interference';

/** 트라이얼의 기대 반응: 제스처 하나 또는 억제(반응하지 않기) */
export type ResponseAction = GestureEvent | 'WITHHOLD';

/**
 * 개발팀용 명세 5. response_type 판정 기준 (문자열 그대로 사용):
 * - correct: 목표/Go 자극에 정해진 동작으로 반응
 * - miss: 목표/Go 자극에 반응하지 않음
 * - false_alarm: 비목표/No-Go 자극에 반응
 * - wrong_movement: 반응은 했지만 잘못된 동작
 * - anticipatory: 자극 제시 후 200ms 이하 반응 (정반응으로 처리하지 않음)
 * - multiple_response: 한 trial에 2회 이상 반응 (오반응 계열)
 * - no_response_correct: 비목표/No-Go 자극에서 반응하지 않음
 */
export type ResponseType =
    | 'correct'
    | 'miss'
    | 'false_alarm'
    | 'wrong_movement'
    | 'anticipatory'
    | 'multiple_response'
    | 'no_response_correct';

/**
 * 판정 모드 (인게임 1/2키로 전환):
 * - gesture: 기존 로직 — GestureClassifier(쉬는자세 대비 상대 판정) + 발-판정선 교차 검사
 * - zone: 튜토리얼 로직 — 화면 고정 구역(타원)에 손 커서가 들어오면 판정
 */
export type InputMode = 'gesture' | 'zone';

export type TargetStatus = 'target' | 'non_target' | 'go' | 'no_go' | 'direction';

export type Congruency = 'congruent' | 'incongruent' | 'none';

export type BlockPosition = 'early' | 'middle' | 'late';

export type Direction = 'up' | 'down' | 'left' | 'right';

// ── 자극 정의 ────────────────────────────────────────────────────────────────

/** 게임1(장난치기)/게임2(햇살 명당) 공용 단일 자극 */
export interface SimpleStimulusDef {
    kind: 'SIMPLE';
    id: string;
    assetKey: string;
    /** 자극 이름 (placeholder 렌더링/디버그용) */
    label: string;
    /** 아트 에셋이 없을 때 placeholder 도형 색상 */
    placeholderColor?: number;
    targetStatus: 'target' | 'non_target' | 'go' | 'no_go';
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
    return s.kind === 'DIRECTION_ARRAY' ? 'direction' : s.targetStatus;
}

export function congruencyOf(s: StimulusDef): Congruency {
    if (s.kind !== 'DIRECTION_ARRAY') return 'none';
    return s.flankerDirections.every(d => d === s.centerDirection) ? 'congruent' : 'incongruent';
}

/** 반응이 필요한 trial인지 (목표/Go/방향) — 정반응률·누락률의 분모 */
export function isActionTrial(s: StimulusDef): boolean {
    return s.expectedResponse !== 'WITHHOLD';
}

// ── 시행 단위 로그 (개발팀용 명세 4-1 필수 필드 전체) ────────────────────────

export interface TrialLogRow {
    participantId: string;
    sessionId: string;
    gameId: string;            // selective | inhibition | interference
    taskType: TaskType;
    phase: GamePhase;
    blockId: string;           // pre | train_1 | train_2 | train_3 | post
    blockPosition: BlockPosition;
    difficultyLevel: number;   // pre/post는 0
    trialIndex: number;
    stimulusId: string;
    targetStatus: TargetStatus;
    congruency: Congruency;
    expectedResponse: ResponseAction;   // expected_movement_type
    actualResponse: GestureEvent | null; // movement_type
    responseType: ResponseType;
    responseCount: number;
    stimulusOnsetMs: number;            // 세션 시작 기준 경과시간
    responseTimestampMs: number | null; // onset + RT
    reactionTimeMs: number | null;
    /** 명세 18-5: 이 시행의 반응 윈도우 동안 포즈가 절반 이상의 프레임에서 안 잡혔는가 */
    trackingLost: boolean;
    /** 이 시행이 어떤 판정 모드에서 수집됐는가 — 모드별 RT 의미는 아래 참고
     *  gesture: RT = 자극 onset → 제스처 문턱(기준선±margin) 통과 시각
     *  zone:    RT = 자극 onset → 손 커서가 판정 구역에 "진입"한 시각
     *           (한손 제스처의 모호성 해소 대기시간은 보정되어 RT에 포함되지 않음) */
    inputMode: InputMode;
}

// ── 블록(구간) 통계 — 개발팀용 명세 7. 공통 지표 계산식 ──────────────────────
// 비율은 모두 0~100(%) 단위. 분모가 0이면 0으로 처리.

export interface BlockStats {
    totalTrials: number;
    actionTrials: number;      // 목표/Go/방향 trial 수
    withholdTrials: number;    // 비목표/No-Go trial 수
    correct: number;
    miss: number;
    falseAlarm: number;
    wrongMovement: number;
    anticipatory: number;
    multipleResponse: number;
    noResponseCorrect: number;
    totalResponses: number;    // 반응이 발생한 trial 수 (예측반응률 분모)
    /** correct / actionTrials × 100 */
    correctRate: number;
    /** miss / actionTrials × 100 */
    missRate: number;
    /** falseAlarm / withholdTrials × 100 */
    falseAlarmRate: number;
    /** anticipatory / totalResponses × 100 */
    anticipatoryRate: number;
    /** 정반응 trial RT만 사용 — correct < 3이면 null */
    rtMeanMs: number | null;
    rtSdMs: number | null;
    rtCv: number | null;
    /** 명세 18-5: 포즈 트래킹 실패로 판정된 trial 수 / 비율(%) */
    trackingLostCount: number;
    trackingFailRate: number;
}
