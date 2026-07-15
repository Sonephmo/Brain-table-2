import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { gameRegistry } from '../config/gameRegistry';
import { assertVisualConsistency } from '../config/types';

export default class PreloadScene extends Phaser.Scene {
    constructor() {
        super(SCENES.PRELOAD);
    }

    preload(): void {
        const barBg = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 600, 24, 0x333344);
        const bar = this.add.rectangle(GAME_WIDTH / 2 - 300, GAME_HEIGHT / 2, 0, 24, 0xffffff).setOrigin(0, 0.5);
        this.load.on('progress', (v: number) => bar.setSize(600 * v, 24));
        this.load.on('complete', () => { barBg.destroy(); bar.destroy(); });

        // ── 메인화면 ────────────────────────────────────────────────────────
        this.load.image('main_bg', 'assets/ui/main_bg.png');
        this.load.image('title_braintable', 'assets/ui/title_braintable.png');
        this.load.image('button_start', 'assets/ui/button_start.png');
        for (let i = 1; i <= 5; i++) {
            this.load.image(`sp_cat_slp_${i}`, `assets/sprites/sp_cat_slp_${i}.png`);
        }
        for (let i = 1; i <= 25; i++) {
            this.load.image(`sp_cat_${i}`, `assets/sprites/sp_cat_${i}.png`);
        }

        // ── 게임 선택 화면 ──────────────────────────────────────────────────
        this.load.image('thumb_selective', 'assets/ui/thumb_selective.png');
        this.load.image('thumb_inhibition', 'assets/ui/thumb_inhibition.png');
        this.load.image('thumb_interference', 'assets/ui/thumb_interference.png');

        // 손 위치를 따라 걷는 고양이 (게임 선택 화면 전용)
        this.load.image('cat_pose_idle', 'assets/sprites/cat_pose_idle.png');
        this.load.image('cat_pose_lookup', 'assets/sprites/cat_pose_lookup.png');
        for (let i = 1; i <= 5; i++) {
            this.load.image(`cat_walk_${i}`, `assets/sprites/cat_walk_${i}.png`);
        }

        // 손 커서 (웹캠 손 위치를 따라다니는 고양이 발) — 편 발/쥔 발
        this.load.image('cursor_idle', 'assets/ui/cursor_idle.png');
        this.load.image('cursor_grab', 'assets/ui/cursor_grab.png');

        // 로딩 오버레이 (카메라/MediaPipe 초기화 대기용)
        this.load.image('loading_text', 'assets/ui/loading_text.png');
        this.load.image('loading_circle', 'assets/ui/loading_circle.png');

        // 게임별 자극/배경 아트가 준비되면 여기서 assetKey(g1_*, g2_*, g3_*)로 로드 —
        // 텍스처가 없으면 렌더러가 placeholder 도형으로 대체한다.
        // ── 게임A(장난치기, selective) — assets/Game A/Code.md 스펙 (원본: assets/Game A/) ──
        // 스테이지별 배경 4종 (level 0=사전/사후, 1~3=훈련)
        this.load.image('g1_bg_01', 'assets/game_a/g1_bg_01.png');
        this.load.image('g1_bg_02', 'assets/game_a/g1_bg_02.png');
        this.load.image('g1_bg_03', 'assets/game_a/g1_bg_03.png');
        this.load.image('g1_bg_04', 'assets/game_a/g1_bg_04.png');
        // 장난감을 내미는 사람 캐릭터 (스테이지별 4종) + 손 오버레이 + 아이템 뒤 글로우
        this.load.image('g1_human_01', 'assets/game_a/g1_human_01.png');
        this.load.image('g1_human_02', 'assets/game_a/g1_human_02.png');
        this.load.image('g1_human_03', 'assets/game_a/g1_human_03.png');
        this.load.image('g1_human_04', 'assets/game_a/g1_human_04.png');
        this.load.image('g1_hand_overlay', 'assets/game_a/g1_hand_overlay.png');
        this.load.image('g1_effect_glow', 'assets/game_a/g1_effect_glow.png');
        // 자극 아이템 7종 (assetKey = g1_<자극 id>)
        this.load.image('g1_feather_wand', 'assets/game_a/g1_feather_wand.png');
        this.load.image('g1_sponge_ball', 'assets/game_a/g1_sponge_ball.png');
        this.load.image('g1_spray_bottle', 'assets/game_a/g1_spray_bottle.png');
        this.load.image('g1_yarn_ball', 'assets/game_a/g1_yarn_ball.png');
        this.load.image('g1_pink_ribbon', 'assets/game_a/g1_pink_ribbon.png');
        this.load.image('g1_blue_toothbrush', 'assets/game_a/g1_blue_toothbrush.png');
        this.load.image('g1_purple_duster', 'assets/game_a/g1_purple_duster.png');
        // 엔딩 일러스트 (Code.md: Game A End BG)
        this.load.image('g1_ending_bg', 'assets/game_a/g1_ending_bg.png');
        // ── 게임B(햇살 명당 탐험, inhibition) — assets/Game B/Code.md 스펙 (원본: assets/Game B/) ──
        // 스테이지별 배경 4종 (level 0=사전/사후, 1~3=훈련) — B_BG_03(124:7)만 Figma 원본에
        // 없어 별도로 받았고, 나머지는 이전에 받아둔 파일을 Code.md 명명대로 재배치했다.
        this.load.image('g2_bg_01', 'assets/game_b/g2_bg_01.png');
        this.load.image('g2_bg_02', 'assets/game_b/g2_bg_02.png');
        this.load.image('g2_bg_03', 'assets/game_b/g2_bg_03.png');
        this.load.image('g2_bg_04', 'assets/game_b/g2_bg_04.png');
        // 아이템 뒤 글로우 (effect_02 — 게임A와 동일 에셋, 전 스테이지 고정 위치)
        this.load.image('g2_effect_glow', 'assets/game_b/g2_effect_glow.png');
        // 자극 아이템 6종 (assetKey = g2_<자극 id>)
        this.load.image('g2_paper_wad', 'assets/game_b/g2_paper_wad.png');
        this.load.image('g2_old_box', 'assets/game_b/g2_old_box.png');
        this.load.image('g2_leaf_pile', 'assets/game_b/g2_leaf_pile.png');
        this.load.image('g2_paper_bag', 'assets/game_b/g2_paper_bag.png');
        this.load.image('g2_black_puddle', 'assets/game_b/g2_black_puddle.png');
        this.load.image('g2_mud_puddle', 'assets/game_b/g2_mud_puddle.png');
        // 엔딩 일러스트 (Code.md: sun-end)
        this.load.image('g2_ending_bg', 'assets/game_b/g2_ending_bg.png');

        // ── Game C(사냥하기) 튜토리얼 ───────────────────────────────────────
        this.load.image('g3_tut_bg', 'assets/ui/g3_tut_bg.png');
        this.load.image('g3_tut_mouse_left', 'assets/ui/g3_tut_mouse_left.png');
        this.load.image('g3_tut_mouse_right', 'assets/ui/g3_tut_mouse_right.png');
        this.load.image('g3_tut_mouse_up', 'assets/ui/g3_tut_mouse_up.png');
        this.load.image('g3_tut_mouse_down', 'assets/ui/g3_tut_mouse_down.png');
        this.load.image('g3_tut_hand_1', 'assets/ui/g3_tut_hand_1.png');
        this.load.image('g3_tut_hand_2', 'assets/ui/g3_tut_hand_2.png');
        this.load.image('effect_good', 'assets/ui/effect_good.png');
        this.load.image('effect_great', 'assets/ui/effect_great.png');
        this.load.image('effect_miss', 'assets/ui/effect_miss.png');

        // ── Game C(사냥하기) 인게임: 카운트다운 + 종료 배너 ────────────────────
        this.load.image('count_3', 'assets/ui/count_3.png');
        this.load.image('count_2', 'assets/ui/count_2.png');
        this.load.image('count_1', 'assets/ui/count_1.png');
        this.load.image('count_start', 'assets/ui/count_start.png');
        this.load.image('g3_ingame_end', 'assets/ui/g3_ingame_end.png');
        this.load.image('g3_ending_bg', 'assets/ui/g3_ending_bg.png');

        // Game C 인게임 쥐 스프라이트 — 튜토리얼과 같은 방향별 이미지를 재사용
        this.load.image('g3_mouse_left', 'assets/ui/g3_tut_mouse_left.png');
        this.load.image('g3_mouse_right', 'assets/ui/g3_tut_mouse_right.png');
        this.load.image('g3_mouse_up', 'assets/ui/g3_tut_mouse_up.png');
        this.load.image('g3_mouse_down', 'assets/ui/g3_tut_mouse_down.png');

        // Game C 인게임 배경 (Code.md: "Game C BG") — 레벨별 전용 배경이 아직 없어
        // 공용 배경 하나만 로드하고, FlankerRenderer가 레벨별 키가 없을 때 이걸로 대체한다.
        this.load.image('g3_bg', 'assets/ui/g3_bg.png');

        // ── 최종 리포트 카드 (Code.md: Report Frame) — 유형별 캐릭터 이미지 ─────
        this.load.image('report_type_a', 'assets/report/Type_A.png');
        this.load.image('report_type_b', 'assets/report/Type_B.png');
        this.load.image('report_type_c', 'assets/report/Type_C.png');
        this.load.image('report_type_d', 'assets/report/Type_D.png');
        this.load.image('report_type_e', 'assets/report/Type_E.png');
        this.load.image('report_type_f', 'assets/report/Type_F.png');
        this.load.image('report_type_g', 'assets/report/Type_G.png');
        // 리포트 카드의 3개 영역(단순선택/억제지속/간섭선택) 미니 아이콘
        this.load.image('report_cat_selective', 'assets/report/Cat_단순선택.png');
        this.load.image('report_cat_inhibition', 'assets/report/Cat_억제지속.png');
        this.load.image('report_cat_interference', 'assets/report/Cat_간섭선택.png');

        // ── 음악/효과음 ─────────────────────────────────────────────────────
        this.load.audio('music_opening', 'assets/music/music_opening.mp3');
        this.load.audio('music_tutorial', 'assets/music/music_tutorial.mp3');
        this.load.audio('music_ending', 'assets/music/music_ending.mp3'); // 게임 종료 시(SessionEndingScene)
        // 게임별 인게임 배경음악 (CognitiveGameScene) — assets/music/Game A/B/C.mp3
        this.load.audio('music_game_a', 'assets/music/music_game_a.mp3');
        this.load.audio('music_game_b', 'assets/music/music_game_b.mp3');
        this.load.audio('music_game_c', 'assets/music/music_game_c.mp3');
        this.load.audio('sfx_countdown', 'assets/music/sfx_countdown.mp3');
        // 시행별 정답/오답 판정 효과음 (assets/good.mp3, assets/miss.mp3)
        this.load.audio('sfx_good', 'assets/music/sfx_good.mp3');
        this.load.audio('sfx_miss', 'assets/music/sfx_miss.mp3');
    }

    create(): void {
        // 잠자는 고양이 루프 애니메이션 (5프레임)
        this.anims.create({
            key: 'cat_sleep',
            frames: Array.from({ length: 5 }, (_, i) => ({ key: `sp_cat_slp_${i + 1}` })),
            frameRate: 3,
            repeat: -1,
        });
        // 시작 버튼을 누르면 재생되는 기상 모션 (1~25프레임, 1회 재생)
        this.anims.create({
            key: 'cat_wake',
            frames: Array.from({ length: 25 }, (_, i) => ({ key: `sp_cat_${i + 1}` })),
            frameRate: 5,
            repeat: 0,
        });
        // 일반 고양이 대기 애니메이션 (엔딩용, 루프)
        this.anims.create({
            key: 'cat_idle',
            frames: Array.from({ length: 25 }, (_, i) => ({ key: `sp_cat_${i + 1}` })),
            frameRate: 10,
            repeat: -1,
        });

        // 손 위치를 따라 걷는 고양이 — 1,2,3,4,5,4,3,2,1... 왕복(yoyo) 반복
        this.anims.create({
            key: 'cat_walk_cycle',
            frames: Array.from({ length: 5 }, (_, i) => ({ key: `cat_walk_${i + 1}` })),
            frameRate: 3,
            yoyo: true,
            repeat: -1,
        });

        // config 규칙 자동 검증: 자극 크기·명도·대비는 전 레벨 동일해야 함
        for (const config of Object.values(gameRegistry)) {
            assertVisualConsistency(config);
        }

        this.startAfterFonts();
    }

    /**
     * @font-face 폰트(NeoDunggeunmo/Noto Sans)는 캔버스 텍스트만으로는 로드가 보장되지 않아,
     * 로드 전에 씬이 시작되면 Phaser가 기본 폰트로 그린 텍스트를 그대로 캐시해버린다.
     * document.fonts로 명시적으로 로드를 기다리되, 실패/미지원 환경에서도 게임이 막히지 않게
     * 최대 3초까지만 기다리고 시작한다.
     */
    private startAfterFonts(): void {
        const start = () => this.scene.start(SCENES.LOGIN);
        try {
            const fontsReady = Promise.all([
                document.fonts.load('32px NeoDunggeunmo'),
                document.fonts.load('32px "Noto Sans"'),
            ]);
            const timeout = new Promise(resolve => setTimeout(resolve, 3000));
            Promise.race([fontsReady, timeout]).then(start, start);
        } catch {
            start();
        }
    }
}
