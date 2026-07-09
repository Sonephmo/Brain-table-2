import type { SimpleStimulusDef } from '../systems/trial/types';
import type { GameConfigV2, StimulusPool } from './types';

// ── 게임 2: 햇살 명당 탐험 — 억제지속주의 (Go/No-Go) ─────────────────────────
// Go 자극엔 양손 내려 밟기(HANDS_DOWN), No-Go(웅덩이)엔 멈추고 기본자세 유지.
// Go:No-Go = 70~80% : 20~30% — 전 구간(사전/사후 포함) 동일 비율.
// 아트/레이아웃은 assets/Game B/Code.md (Figma "B Game play 1~5") 스펙을 따른다:
//   배경 매핑 — level 0(사전/사후)=B_BG_01, 1=B_BG_02, 2=B_BG_03, 3=B_BG_04
//   자극 크기 — 500x500 (전 레벨 동일, 배경만 변경)

const item = (
    id: string, label: string, color: number,
    targetStatus: 'go' | 'no_go',
): SimpleStimulusDef => ({
    kind: 'SIMPLE', id, label,
    assetKey: `g2_${id}`,
    placeholderColor: color,
    targetStatus,
    expectedResponse: targetStatus === 'go' ? 'HANDS_DOWN' : 'WITHHOLD',
});

const PAPER   = item('paper_wad', '하얀 종이 뭉치', 0xf8fafc, 'go');
const BOX     = item('old_box', '낡은 택배 박스', 0xd6a35c, 'go');
const LEAF    = item('leaf_pile', '갈색 낙엽 뭉치', 0xb45309, 'go');
const BAG     = item('paper_bag', '구겨진 종이봉투', 0xe7d8b1, 'go');
const PUDDLE  = item('black_puddle', '까만 물웅덩이', 0x1e293b, 'no_go');
// 기획 문서상 이름은 "갈색 진흙 웅덩이"이지만 실제 디자인 에셋(B_Sticks_item)은 나뭇가지
// 더미 그림이라 라벨을 실제 그림에 맞게 고쳤다(id/assetKey는 로그·에셋 매핑 호환을 위해
// mud_puddle 유지). 갈색 낙엽 뭉치(LEAF)와 색·형태가 비슷해 "유사 자극" 의도는 그대로 유지됨.
const MUD     = item('mud_puddle', '갈색 나뭇가지 더미', 0x78350f, 'no_go');

const pool = (items: SimpleStimulusDef[], noGoIds: string[]): StimulusPool => ({
    items,
    ratioGroupIds: noGoIds,
    ratioMin: 0.20,
    ratioMax: 0.30,
    maxRepeatRun: 2,
});

// 사전/사후 고정 스크립트 — Go 15(75%) : No-Go 5(25%), 동일 id 3연속 없음
const FIXED_SCRIPT = [
    'paper_wad', 'old_box', 'paper_wad', 'black_puddle', 'old_box',
    'paper_wad', 'old_box', 'paper_wad', 'black_puddle', 'old_box',
    'paper_wad', 'old_box', 'black_puddle', 'paper_wad', 'old_box',
    'paper_wad', 'black_puddle', 'old_box', 'paper_wad', 'black_puddle',
];

export const game2Config: GameConfigV2 = {
    gameId: 'inhibition',
    title: '햇살 명당 탐험',
    subtitle: '골목길 산책',
    basePose: 'hands_up_loose',
    gestureGuide: '밟아도 되는 건 양손 내려 밟기, 웅덩이는 멈추기!',
    levels: [
        { // 사전/사후 측정 — B Game play 1/5 (B_BG_01)
            level: 0,
            pool: pool([PAPER, BOX, PUDDLE], ['black_puddle']),
            fixedScript: FIXED_SCRIPT,
            visual: { stimulusSize: 500, background: 'g2_bg_01' },
        },
        { // 훈련 1 — Go에 낙엽 뭉치 추가 (B Game play 2, B_BG_02)
            level: 1,
            pool: pool([PAPER, BOX, LEAF, PUDDLE], ['black_puddle']),
            visual: { stimulusSize: 500, background: 'g2_bg_02' },
        },
        { // 훈련 2 — Go에 종이봉투 추가 (B Game play 3, B_BG_03)
            level: 2,
            pool: pool([PAPER, BOX, LEAF, BAG, PUDDLE], ['black_puddle']),
            visual: { stimulusSize: 500, background: 'g2_bg_03' },
        },
        { // 훈련 3 — 유사 No-Go(갈색 나뭇가지 더미 vs 갈색 낙엽=Go) 추가 (B Game play 4, B_BG_04)
            level: 3,
            pool: pool([PAPER, BOX, LEAF, BAG, PUDDLE, MUD], ['black_puddle', 'mud_puddle']),
            visual: { stimulusSize: 500, background: 'g2_bg_04' },
        },
    ],
};
