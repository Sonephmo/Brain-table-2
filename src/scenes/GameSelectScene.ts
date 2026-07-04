import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';

// TODO(Phase 8): 실제 3개 고양이 게임 썸네일 + 주먹-홀드-선택 커서 UX (v1 GameSelectScene.ts 패턴 재사용)
export default class GameSelectScene extends Phaser.Scene {
    constructor() {
        super(SCENES.GAME_SELECT);
    }

    create(): void {
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x223344);
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '게임 선택 (임시) — 클릭해서 계속', {
            fontSize: '40px', color: '#ffffff',
        }).setOrigin(0.5);

        this.input.once('pointerdown', () => {
            this.scene.start(SCENES.CAMERA_CHECK, { gameId: 'game1_play' });
        });
    }
}
