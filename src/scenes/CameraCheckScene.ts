import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';

// TODO(Phase 2/8): 카메라+포즈 감지 확인, 기본자세 확인 후 GestureClassifier 중립 캘리브레이션 캡처
export default class CameraCheckScene extends Phaser.Scene {
    private gameId = 'game1_play';

    constructor() {
        super(SCENES.CAMERA_CHECK);
    }

    init(data: { gameId?: string }): void {
        this.gameId = data.gameId ?? 'game1_play';
    }

    create(): void {
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x2a3a4a);
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, `카메라 체크 (임시, ${this.gameId}) — 클릭해서 계속`, {
            fontSize: '36px', color: '#ffffff',
        }).setOrigin(0.5);

        this.input.once('pointerdown', () => {
            this.scene.start(SCENES.COGNITIVE_GAME, { gameId: this.gameId });
        });
    }
}
