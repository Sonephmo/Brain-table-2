import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';

// TODO(Phase 7): 게임별 고양이 엔딩 연출(잠든 고양이 / 식빵 굽는 고양이 / 만족한 고양이)
export default class EndingScene extends Phaser.Scene {
    constructor() {
        super(SCENES.ENDING);
    }

    create(): void {
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x555555);
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '엔딩 (임시) — 클릭해서 처음으로', {
            fontSize: '36px', color: '#ffffff',
        }).setOrigin(0.5);

        this.input.once('pointerdown', () => this.scene.start(SCENES.INTRO));
    }
}
