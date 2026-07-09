import type { SimpleStimulusDef } from '../systems/trial/types';
import type { GameConfigV2, StimulusPool } from './types';

// ── 게임 1: 장난치기 (인간과 놀기) — 단순선택주의 ────────────────────────────
// 목표(파란 깃털 낚싯대)가 나올 때만 만세(ARMS_UP), 나머지는 무시.
// 레벨이 오를수록 비목표 종류가 늘고, 3단계에서 목표와 유사한(파란/막대형) 자극 추가.
// 아트/레이아웃은 assets/Game A/Code.md (Figma "A Game play 1~5") 스펙을 따른다:
//   배경 매핑 — level 0(사전/사후)=A_BG_01, 1=A_BG_02, 2=A_BG_03, 3=A_BG_04
//   자극 크기 — 500x500 (전 레벨 동일, 배경만 변경)

const item = (
    id: string, label: string, color: number,
    targetStatus: 'target' | 'non_target',
): SimpleStimulusDef => ({
    kind: 'SIMPLE', id, label,
    assetKey: `g1_${id}`,
    placeholderColor: color,
    targetStatus,
    expectedResponse: targetStatus === 'target' ? 'ARMS_UP' : 'WITHHOLD',
});

const TARGET      = item('feather_wand', '파란 깃털 낚싯대', 0x3b82f6, 'target');
const SPONGE_BALL = item('sponge_ball', '노란 스펀지공', 0xfacc15, 'non_target');
const SPRAY       = item('spray_bottle', '분무기', 0x94a3b8, 'non_target');
const YARN        = item('yarn_ball', '털실공', 0xf472b6, 'non_target');
const RIBBON      = item('pink_ribbon', '분홍 리본', 0xec4899, 'non_target');
const DUSTER      = item('purple_duster', '보라색 먼지떨이', 0x8b5cf6, 'non_target');
const BLUE_BRUSH  = item('blue_toothbrush', '파란색 칫솔', 0x60a5fa, 'non_target');

const pool = (items: SimpleStimulusDef[]): StimulusPool => ({
    items,
    ratioGroupIds: ['feather_wand'],
    ratioMin: 0.30,
    ratioMax: 0.40,
    maxRepeatRun: 2,
});

// 사전/사후 고정 스크립트 — 목표 7/20(35%), 동일 id 3연속 없음
const FIXED_SCRIPT = [
    'feather_wand', 'sponge_ball', 'spray_bottle', 'feather_wand', 'sponge_ball',
    'spray_bottle', 'feather_wand', 'sponge_ball', 'feather_wand', 'spray_bottle',
    'sponge_ball', 'feather_wand', 'spray_bottle', 'sponge_ball', 'feather_wand',
    'spray_bottle', 'sponge_ball', 'feather_wand', 'spray_bottle', 'sponge_ball',
];

export const game1Config: GameConfigV2 = {
    gameId: 'selective',
    title: '장난치기',
    subtitle: '인간과 놀기',
    basePose: 'hands_up_loose',
    gestureGuide: '파란 깃털 낚싯대가 나오면 만세!',
    levels: [
        { // 사전/사후 측정 — A Game play 1/5 (A_BG_01)
            level: 0,
            pool: pool([TARGET, SPONGE_BALL, SPRAY]),
            fixedScript: FIXED_SCRIPT,
            visual: { stimulusSize: 500, background: 'g1_bg_01' },
        },
        { // 훈련 1 — 털실공 추가 (A Game play 2, A_BG_02)
            level: 1,
            pool: pool([TARGET, SPONGE_BALL, SPRAY, YARN]),
            visual: { stimulusSize: 500, background: 'g1_bg_02' },
        },
        { // 훈련 2 — 분홍 리본 추가 (A Game play 3, A_BG_03)
            level: 2,
            pool: pool([TARGET, SPONGE_BALL, SPRAY, YARN, RIBBON]),
            visual: { stimulusSize: 500, background: 'g1_bg_03' },
        },
        { // 훈련 3 — 유사 자극(보라 먼지떨이, 파란 칫솔) 추가 (A Game play 4, A_BG_04)
            level: 3,
            pool: pool([TARGET, SPONGE_BALL, SPRAY, YARN, RIBBON, DUSTER, BLUE_BRUSH]),
            visual: { stimulusSize: 500, background: 'g1_bg_04' },
        },
    ],
};
