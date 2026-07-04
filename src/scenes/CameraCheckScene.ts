import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { gameRegistry } from '../config/gameRegistry';
import { cameraService } from '../input/CameraService';
import { mediaPipeService } from '../input/MediaPipeService';
import { gestureService } from '../input/GestureService';
import type { TaskType } from '../systems/trial/types';

const POSE_HOLD_MS = 1500; // 기본자세를 이 시간만큼 유지하면 캘리브레이션

const BASE_POSE_GUIDE: Record<string, string> = {
    hands_up_loose: '고양이처럼 두 손을 가볍게 들어주세요',
    hands_chest: '가슴 앞에 양손을 모아 가볍게 쥐어주세요',
};

export default class CameraCheckScene extends Phaser.Scene {
    private gameId: TaskType = 'selective';
    private statusText!: Phaser.GameObjects.Text;
    private holdBar!: Phaser.GameObjects.Rectangle;
    private holdMs = 0;
    private calibrated = false;
    private cameraFailed = false;
    private starting = false;

    constructor() {
        super(SCENES.CAMERA_CHECK);
    }

    init(data: { gameId?: TaskType }): void {
        this.gameId = data.gameId ?? 'selective';
        this.holdMs = 0;
        this.calibrated = false;
        this.cameraFailed = false;
        this.starting = false;
    }

    create(): void {
        const config = gameRegistry[this.gameId];

        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1a2030);
        this.add.text(GAME_WIDTH / 2, 180, `${config.title} — 준비하기`, {
            fontSize: '52px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);

        this.add.text(GAME_WIDTH / 2, 320, BASE_POSE_GUIDE[config.basePose], {
            fontSize: '38px', color: '#fbbf24',
        }).setOrigin(0.5);

        this.add.text(GAME_WIDTH / 2, 390, config.gestureGuide, {
            fontSize: '28px', color: '#cbd5e1',
        }).setOrigin(0.5);

        this.statusText = this.add.text(GAME_WIDTH / 2, 560, '카메라 연결 중...', {
            fontSize: '32px', color: '#94a3b8',
        }).setOrigin(0.5);

        this.add.rectangle(GAME_WIDTH / 2, 660, 604, 36, 0x000000, 0.5)
            .setStrokeStyle(2, 0x64748b);
        this.holdBar = this.add.rectangle(GAME_WIDTH / 2 - 300, 660, 0, 28, 0x4ade80)
            .setOrigin(0, 0.5);

        this.add.text(GAME_WIDTH / 2, 860, 'Space: 키보드 모드로 바로 시작  /  ESC: 게임 선택으로', {
            fontSize: '24px', color: '#64748b',
        }).setOrigin(0.5);

        this.input.keyboard?.on('keydown-SPACE', () => this.startGame());
        this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.GAME_SELECT));

        this.initCameraAsync();
        this.cameras.main.fadeIn(300, 0, 0, 0);
    }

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
            this.statusText.setText('몸이 화면에 보이도록 서서 기본자세를 잡아주세요');
        } catch {
            this.cameraFailed = true;
            this.statusText.setText('카메라를 사용할 수 없어요 — Space를 눌러 키보드 모드로 진행');
            this.statusText.setColor('#f87171');
        }
    }

    update(_time: number, delta: number): void {
        if (this.cameraFailed || this.calibrated || this.starting) return;

        const pose = gestureService.getLastPose();
        const poseOk = !!(pose?.visible && pose.leftWrist && pose.rightWrist && pose.nose);

        if (poseOk) {
            this.holdMs += delta;
            this.statusText.setText('좋아요! 자세를 그대로 유지해주세요');
            this.statusText.setColor('#4ade80');
        } else {
            this.holdMs = 0;
            if (mediaPipeService.isRunning()) {
                this.statusText.setText('몸이 화면에 보이도록 서서 기본자세를 잡아주세요');
                this.statusText.setColor('#94a3b8');
            }
        }

        this.holdBar.setSize(600 * Math.min(this.holdMs / POSE_HOLD_MS, 1), 28);

        if (this.holdMs >= POSE_HOLD_MS) {
            if (gestureService.calibrateFromCurrent()) {
                this.calibrated = true;
                this.statusText.setText('준비 완료! 곧 시작합니다');
                this.time.delayedCall(900, () => this.startGame());
            } else {
                this.holdMs = 0;
            }
        }
    }

    private startGame(): void {
        if (this.starting) return;
        this.starting = true;
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            this.scene.start(SCENES.COGNITIVE_GAME, { gameId: this.gameId });
        });
    }
}
