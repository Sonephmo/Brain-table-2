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

        // 게임별 자극/배경 아트가 준비되면 여기서 assetKey(g1_*, g2_*, g3_*)로 로드 —
        // 텍스처가 없으면 렌더러가 placeholder 도형으로 대체한다.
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
            frameRate: 8,
            yoyo: true,
            repeat: -1,
        });

        // config 규칙 자동 검증: 자극 크기·명도·대비는 전 레벨 동일해야 함
        for (const config of Object.values(gameRegistry)) {
            assertVisualConsistency(config);
        }

        this.scene.start(SCENES.INTRO);
    }
}
