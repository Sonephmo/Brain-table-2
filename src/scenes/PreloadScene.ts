import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';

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
        for (let i = 1; i <= 7; i++) {
            this.load.image(`sp_cat_slp_${i}`, `assets/sprites/sp_cat_slp_${i}.png`);
        }

        // TODO(Phase 4-6): 게임별 자극/배경 에셋 로드
    }

    create(): void {
        // 잠자는 고양이 루프 애니메이션 (개별 이미지 7프레임)
        this.anims.create({
            key: 'cat_sleep',
            frames: Array.from({ length: 7 }, (_, i) => ({ key: `sp_cat_slp_${i + 1}` })),
            frameRate: 6,
            repeat: -1,
        });

        this.scene.start(SCENES.INTRO);
    }
}
