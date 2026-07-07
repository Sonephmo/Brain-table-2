import type { Direction, DirectionArrayStimulusDef, ResponseAction } from '../systems/trial/types';
import type { GameConfigV2, StimulusPool } from './types';

// ── 게임 3: 사냥하기 — 간섭선택주의 (플랭커 과제) ────────────────────────────
// 5마리 쥐 중 가운데 쥐의 방향만 보고 반응. 주변 쥐(플랭커)는 무시.
// 좌→왼손 들기, 우→오른손 들기, 상→양손 위로, 하→양손 아래로.
// 사전/사후: 좌우만, 전부 일치(congruent). 레벨↑ → 불일치 비율/방향 종류 증가.

const RESPONSE_OF: Record<Direction, ResponseAction> = {
    left: 'LEFT_RAISE',
    right: 'RIGHT_RAISE',
    up: 'ARMS_UP',
    down: 'HANDS_DOWN',
};

const mice = (id: string, center: Direction, flankers: Direction[]): DirectionArrayStimulusDef => ({
    kind: 'DIRECTION_ARRAY',
    id,
    centerDirection: center,
    flankerDirections: flankers,
    expectedResponse: RESPONSE_OF[center],
});

// 일치 조건 (플랭커 = 중앙)
const CONG_L = mice('cong_left',  'left',  ['left', 'left', 'left', 'left']);
const CONG_R = mice('cong_right', 'right', ['right', 'right', 'right', 'right']);
const CONG_U = mice('cong_up',    'up',    ['up', 'up', 'up', 'up']);
const CONG_D = mice('cong_down',  'down',  ['down', 'down', 'down', 'down']);

// 약한 불일치 — 플랭커 4마리 중 1~2마리만 다른 방향 (훈련 1)
const WEAK_L = mice('weak_inc_left',  'left',  ['right', 'left', 'left', 'right']);
const WEAK_R = mice('weak_inc_right', 'right', ['left', 'right', 'right', 'left']);

// 강한 불일치 — 플랭커 전원이 반대 방향 (훈련 2)
const STRONG_L = mice('strong_inc_left',  'left',  ['right', 'right', 'right', 'right']);
const STRONG_R = mice('strong_inc_right', 'right', ['left', 'left', 'left', 'left']);

// 복합 불일치 — 상하좌우 혼합 플랭커 (훈련 3)
const MIX_L = mice('mix_inc_left',  'left',  ['up', 'right', 'down', 'right']);
const MIX_R = mice('mix_inc_right', 'right', ['down', 'left', 'up', 'left']);
const MIX_U = mice('mix_inc_up',    'up',    ['left', 'down', 'right', 'down']);
const MIX_D = mice('mix_inc_down',  'down',  ['right', 'up', 'left', 'up']);

const pool = (
    items: DirectionArrayStimulusDef[],
    incongruentIds: string[],
    ratioMin: number,
    ratioMax: number,
): StimulusPool => ({
    items,
    ratioGroupIds: incongruentIds,
    ratioMin,
    ratioMax,
    maxRepeatRun: 2,
});

// 사전/사후 고정 스크립트 — 좌 10 : 우 10, 전부 일치, 동일 id 3연속 없음
const FIXED_SCRIPT = [
    'cong_left', 'cong_right', 'cong_left', 'cong_left', 'cong_right',
    'cong_right', 'cong_left', 'cong_right', 'cong_left', 'cong_right',
    'cong_right', 'cong_left', 'cong_right', 'cong_left', 'cong_left',
    'cong_right', 'cong_left', 'cong_right', 'cong_right', 'cong_left',
];

export const game3Config: GameConfigV2 = {
    gameId: 'interference',
    title: '사냥하기',
    subtitle: '가운데 쥐를 노려라',
    basePose: 'hands_chest',
    gestureGuide: '가운데 쥐가 보는 방향으로만 반응!',
    levels: [
        { // 사전/사후 측정 — 골목 입구, 전부 일치 조건
            level: 0,
            pool: pool([CONG_L, CONG_R], [], 0, 0),
            fixedScript: FIXED_SCRIPT,
            visual: { stimulusSize: 500, background: 'g3_bg_entrance' },
        },
        { // 훈련 1 — 약한 불일치 40~60% (지붕 위 길)
            level: 1,
            pool: pool(
                [CONG_L, CONG_R, WEAK_L, WEAK_R],
                ['weak_inc_left', 'weak_inc_right'],
                0.40, 0.60,
            ),
            visual: { stimulusSize: 500, background: 'g3_bg_roof' },
        },
        { // 훈련 2 — 강한 불일치 60~80% (담벼락 길)
            level: 2,
            pool: pool(
                [CONG_L, CONG_R, STRONG_L, STRONG_R],
                ['strong_inc_left', 'strong_inc_right'],
                0.60, 0.80,
            ),
            visual: { stimulusSize: 500, background: 'g3_bg_wall' },
        },
        { // 훈련 3 — 상하좌우 복합 간섭 (골목 담벼락)
            level: 3,
            pool: pool(
                [CONG_L, CONG_R, CONG_U, CONG_D, MIX_L, MIX_R, MIX_U, MIX_D],
                ['mix_inc_left', 'mix_inc_right', 'mix_inc_up', 'mix_inc_down'],
                0.60, 0.80,
            ),
            visual: { stimulusSize: 500, background: 'g3_bg_alley' },
        },
    ],
};
