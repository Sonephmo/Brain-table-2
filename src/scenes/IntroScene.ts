import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import { addCatShadow } from '../ui/CatShadow';
import { HandCursor } from '../ui/HandCursor';
import { cameraService } from '../input/CameraService';
import { mediaPipeService } from '../input/MediaPipeService';
import { handLandmarkerService } from '../input/HandLandmarkerService';
import { gestureService } from '../input/GestureService';

// Figma "1_0 Main title" 스펙 기준 좌표 (assets/1_0 Main title/Code.md)
const TITLE_X = 960;        // left 192 + 1536/2
const TITLE_Y = 355;        // top -51 + 813/2
const BUTTON_X = 960;       // left 712 + 496/2
const BUTTON_Y = 759;       // top 674 + 171/2
const BUTTON_W = 496;
const BUTTON_H = 171;
const CAT_X = 946;          // left 824 + 244/2
const CAT_Y = 967;          // top 845 + 244/2

export default class IntroScene extends Phaser.Scene {
    private cat!: Phaser.GameObjects.Sprite;
    private startBtn!: Phaser.GameObjects.Image;
    private started = false;
    private handCursor!: HandCursor;
    private music?: Phaser.Sound.BaseSound;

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

        this.startBtn = this.add.image(BUTTON_X, BUTTON_Y, 'button_start')
            .setInteractive({ useHandCursor: true });

        this.startBtn.on('pointerover', () => this.tweens.add({ targets: this.startBtn, scale: 1.06, duration: 120 }));
        this.startBtn.on('pointerout',  () => this.tweens.add({ targets: this.startBtn, scale: 1.0,  duration: 120 }));
        this.startBtn.on('pointerdown', () => this.startGame());
        this.input.keyboard?.once('keydown-SPACE', () => this.startGame());

        // 버튼 숨쉬기 펄스 — 시선 유도
        this.tweens.add({
            targets: this.startBtn, scale: { from: 1.0, to: 1.03 },
            duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        });

        this.cameras.main.fadeIn(400, 0, 0, 0);

        this.music = this.sound.add('music_opening');
        this.music.play({ loop: true, volume: 0.5 });

        this.handCursor = new HandCursor(this);
        this.events.once('shutdown', () => {
            this.handCursor.destroy();
            // destroy까지 해야 사운드 매니저에서 제거된다 — stop만 하면 "처음으로"로
            // 인트로에 재진입할 때마다 인스턴스가 하나씩 쌓인다
            this.music?.destroy();
            this.music = undefined;
        });
        this.initCameraAsync();
    }

    update(_time: number, delta: number): void {
        const pose = gestureService.getLastPose();
        let overButton = false;
        if (pose?.visible && pose.handCenter) {
            const x = pose.handCenter.x * GAME_WIDTH;
            const y = pose.handCenter.y * GAME_HEIGHT;
            overButton =
                x >= BUTTON_X - BUTTON_W / 2 && x <= BUTTON_X + BUTTON_W / 2 &&
                y >= BUTTON_Y - BUTTON_H / 2 && y <= BUTTON_Y + BUTTON_H / 2;
        }
        // 손을 버튼 위에 일정 시간 유지하면 마우스 클릭과 동일하게 트리거
        if (this.handCursor.update(delta, overButton)) {
            this.startGame();
        }
    }

    // ── 카메라/포즈 인식 미리 연결 (손 커서를 첫 화면부터 보여주기 위해) ──────────
    private async initCameraAsync(): Promise<void> {
        try {
            let video: HTMLVideoElement;
            if (cameraService.isReady()) {
                video = cameraService.videoElement!;
            } else {
                video = await cameraService.start();
            }
            if (!mediaPipeService.isRunning()) {
                await mediaPipeService.init(video);
            }
            if (!handLandmarkerService.isRunning()) {
                await handLandmarkerService.init(video);
            }
        } catch {
            // 카메라 없음 — 마우스/키보드로만 진행 (정상 동작)
        }
    }

    private startGame(): void {
        if (this.started) return;
        this.started = true;

        // 애니메이션이 진행되는 동안 다시 누르지 못하도록 시작 버튼을 제거
        this.tweens.killTweensOf(this.startBtn);
        this.startBtn.setVisible(false);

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
