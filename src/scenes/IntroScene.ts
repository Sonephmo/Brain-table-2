import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import { addCatShadow } from '../ui/CatShadow';

// Figma "1_0 Main title" 스펙 기준 좌표 (assets/1_0 Main title/Code.md)
const TITLE_X = 960;        // left 192 + 1536/2
const TITLE_Y = 355;        // top -51 + 813/2
const BUTTON_X = 960;       // left 712 + 496/2
const BUTTON_Y = 759;       // top 674 + 171/2
const CAT_X = 946;          // left 824 + 244/2
const CAT_Y = 967;          // top 845 + 244/2

export default class IntroScene extends Phaser.Scene {
    private cat!: Phaser.GameObjects.Sprite;
    private started = false;

    constructor() {
        super(SCENES.INTRO);
    }

    create(): void {
        this.started = false;

        const bg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'main_bg')
            .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        try {
            // Figma: filter blur(2px) — postFX 미지원 환경이면 원본 그대로 표시
            (bg as any).postFX?.addBlur(0, 2, 2, 1);
        } catch { /* noop */ }

        this.add.image(TITLE_X, TITLE_Y, 'title_braintable');

        // 잠자는 고양이 (그림자 → 스프라이트 순서로 겹침)
        addCatShadow(this, CAT_X, CAT_Y);
        this.cat = this.add.sprite(CAT_X, CAT_Y, 'sp_cat_slp_1').play('cat_sleep');

        const startBtn = this.add.image(BUTTON_X, BUTTON_Y, 'button_start')
            .setInteractive({ useHandCursor: true });

        startBtn.on('pointerover', () => this.tweens.add({ targets: startBtn, scale: 1.06, duration: 120 }));
        startBtn.on('pointerout',  () => this.tweens.add({ targets: startBtn, scale: 1.0,  duration: 120 }));
        startBtn.on('pointerdown', () => this.startGame());
        this.input.keyboard?.once('keydown-SPACE', () => this.startGame());

        // 버튼 숨쉬기 펄스 — 시선 유도
        this.tweens.add({
            targets: startBtn, scale: { from: 1.0, to: 1.03 },
            duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        });

        this.cameras.main.fadeIn(400, 0, 0, 0);
    }

    private startGame(): void {
        if (this.started) return;
        this.started = true;

        // 고양이가 깨어나는 모션(1~25프레임)을 한 번 재생한 뒤 다음 화면으로 전환
        this.cat.play('cat_wake');
        this.cat.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.goToGameSelect());
    }

    private goToGameSelect(): void {
        sessionStore.startNewSession(); // 새 참가자 세션 시작
        // 배경이 GameSelectScene과 동일해서 디졸브 없이 한 프레임 안에서 즉시 전환한다
        this.scene.start(SCENES.GAME_SELECT);
    }
}
