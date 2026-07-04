import type { GamePhase } from '../systems/trial/types';

/** 자극 간격 2초 고정 (기획안/지침 공통) */
export const STIMULUS_INTERVAL_MS = 2000;

/** 한 구간(블록) 40초 */
export const PHASE_DURATION_MS = 40000;

/** 40초 ÷ 2초 = 블록당 정확히 20 trial */
export const TRIALS_PER_PHASE = PHASE_DURATION_MS / STIMULUS_INTERVAL_MS; // 20

/** RT가 이 값 이하이면 예측반응(성급 반응)으로 분류 — 지침 6-1 */
export const ANTICIPATORY_MS = 200;

/** 세션의 고정 구간 순서 — 구간 사이 gap 없음 */
export const PHASES: GamePhase[] = ['PRE_MEASURE', 'TRAIN_1', 'TRAIN_2', 'TRAIN_3', 'POST_MEASURE'];

/** 적응형 난이도 사다리 범위 (사전/사후 측정은 level 0 고정, 사다리 밖) */
export const ADAPTIVE_MIN_LEVEL = 1;
export const ADAPTIVE_MAX_LEVEL = 3;
