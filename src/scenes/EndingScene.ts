import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { gameRegistry } from '../config/gameRegistry';
import { addCatShadow } from '../ui/CatShadow';
import type { TaskType } from '../systems/trial/types';

interface EndingSpec {
    caption: string;
    /** 잠자는 고양이 vs 일반 고양이 애니메이션 */
    anim: 'cat_sleep' | 'cat_idle';
    bgColor: number;
}

// 기획: 게임별 엔딩 — 지쳐 잠든 고양이 / 식빵 굽는 고양이 / 만족한 고양이
const ENDINGS: Record<TaskType, EndingSpec> = {
    selective:    { caption: '신나게 놀고 지쳐 잠들었다냥...', anim: 'cat_sleep', bgColor: 0x2d3548 },
    inhibition:   { caption: '햇살 명당에서 식빵 굽는 중이다냥~', anim: 'cat_idle', bgColor: 0xc9a86a },
    interference: { caption: '사냥 성공! 뿌듯하다냥!', anim: 'cat_idle', bgColor: 0x8a5a44 },
};

export default class EndingScene extends Phaser.Scene {
    private gameId: TaskType = 'selective';

    constructor() {
        super(SCENES.ENDING);
    }

    init(data: { gameId?: TaskType }): void {
        this.gameId = data.gameId ?? 'selective';
    }

    create(): void {
        const spec = ENDINGS[this.gameId];
        const config = gameRegistry[this.gameId];

        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, spec.bgColor);

        this.add.text(GAME_WIDTH / 2, 220, `${config.title} 완료!`, {
            fontSize: '64px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);

        // 고양이 애니메이션 (그림자 + 스프라이트) — 다른 씬과 동일한 비율의 그림자
        const CAT_SCALE = 1.6;
        addCatShadow(this, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 60, CAT_SCALE);
        const cat = this.add.sprite(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 60, 'sp_cat_slp_1').setScale(CAT_SCALE);
        if (this.anims.exists(spec.anim)) cat.play(spec.anim);

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 300, spec.caption, {
            fontSize: '40px', color: '#ffffff',
        }).setOrigin(0.5);

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 90, '클릭하거나 Space를 눌러 계속', {
            fontSize: '26px', color: '#ffffffaa',
        }).setOrigin(0.5);

        let proceeding = false;
        const proceed = () => {
            if (proceeding) return;
            proceeding = true;
            this.cameras.main.fadeOut(400, 0, 0, 0);
            this.cameras.main.once('camerafadeoutcomplete', () => {
                this.scene.start(SCENES.RESULT, { gameId: this.gameId });
            });
        };
        this.input.once('pointerdown', proceed);
        this.input.keyboard?.once('keydown-SPACE', proceed);
        // 부스 회전을 위해 6초 후 자동 진행
        this.time.delayedCall(6000, proceed);

        this.cameras.main.fadeIn(400, 0, 0, 0);
    }
}
