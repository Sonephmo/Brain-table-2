import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';

// TODO(Phase 7): SessionReport 표시 (사전/사후 비교 + 훈련 로그 요약)
export default class ResultScene extends Phaser.Scene {
    private gameId = 'game1_play';

    constructor() {
        super(SCENES.RESULT);
    }

    init(data: { gameId?: string }): void {
        this.gameId = data.gameId ?? 'game1_play';
    }

    create(): void {
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x443322);
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '결과 리포트 (임시) — 클릭해서 계속', {
            fontSize: '36px', color: '#ffffff',
        }).setOrigin(0.5);

        this.input.once('pointerdown', () => {
            this.scene.start(SCENES.ENDING, { gameId: this.gameId });
        });
    }
}
