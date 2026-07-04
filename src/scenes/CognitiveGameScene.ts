import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';

// TODO(Phase 3-6): SessionRunner/TrialLogger/AdaptiveDifficultyController + gameId별 IGameRenderer 연결
export default class CognitiveGameScene extends Phaser.Scene {
    private gameId = 'game1_play';

    constructor() {
        super(SCENES.COGNITIVE_GAME);
    }

    init(data: { gameId?: string }): void {
        this.gameId = data.gameId ?? 'game1_play';
    }

    create(): void {
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x334422);
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, `게임플레이 (임시, ${this.gameId}) — 클릭해서 계속`, {
            fontSize: '36px', color: '#ffffff',
        }).setOrigin(0.5);

        this.input.once('pointerdown', () => {
            this.scene.start(SCENES.RESULT, { gameId: this.gameId });
        });
    }
}
