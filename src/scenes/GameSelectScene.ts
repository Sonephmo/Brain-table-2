import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import type { TaskType } from '../systems/trial/types';

// Figma "2 Main select" 스펙 기준 좌표 (assets/2 Main select/Code.md)
// 씬1의 기상 모션(1~25프레임)이 끝난 지점을 이어받는 26번째 프레임 — 전환 없이 이어짐
const CAT_X = 960;   // left 838 + 244/2
const CAT_Y = 931;   // top 809 + 244/2

const THUMB_Y = 488;  // top 238 + 500/2
const THUMB_SIZE = 500;
const THUMB_X: Record<TaskType, number> = {
    selective: 363,     // left 113 + 500/2
    inhibition: 960,    // left 710 + 500/2
    interference: 1557, // left 1307 + 500/2
};
const THUMB_KEY: Record<TaskType, string> = {
    selective: 'thumb_selective',
    inhibition: 'thumb_inhibition',
    interference: 'thumb_interference',
};
const GAME_ORDER: TaskType[] = ['selective', 'inhibition', 'interference'];

export default class GameSelectScene extends Phaser.Scene {
    private selected = false;

    constructor() {
        super(SCENES.GAME_SELECT);
    }

    create(): void {
        this.selected = false;

        // 메인화면과 동일한 배경 — 씬1 기상 모션이 디졸브 없이 그대로 이어지도록
        const bg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'main_bg')
            .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        try {
            (bg as any).postFX?.addBlur(0, 2, 2, 1);
        } catch { /* noop */ }

        this.add.text(GAME_WIDTH / 2, 100, '오늘의 훈련을 골라보라냥', {
            fontSize: '52px', color: '#ffffff', fontStyle: 'bold',
            stroke: '#00000080', strokeThickness: 6,
        }).setOrigin(0.5);
        this.add.text(GAME_WIDTH / 2, 160, '3개를 모두 마치면 나의 집중냥 유형을 알 수 있어요', {
            fontSize: '24px', color: '#ffffff',
            stroke: '#00000080', strokeThickness: 4,
        }).setOrigin(0.5);

        GAME_ORDER.forEach((gameId, i) => this.buildThumb(gameId, i));

        // 씬1에서 걸어 들어온 고양이 — 26번째 프레임(정적), 바닥 그림자
        this.add.ellipse(CAT_X + 2, CAT_Y + 108, 200, 36, 0x000000, 0.25);
        this.add.image(CAT_X, CAT_Y, 'sp_cat_26');

        // 키보드: 1/2/3 선택, ESC 인트로
        this.input.keyboard?.on('keydown-ONE', () => this.selectGame(GAME_ORDER[0]));
        this.input.keyboard?.on('keydown-TWO', () => this.selectGame(GAME_ORDER[1]));
        this.input.keyboard?.on('keydown-THREE', () => this.selectGame(GAME_ORDER[2]));
        this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.INTRO));
        // 디졸브 없이 즉시 표시 (fadeIn 사용 안 함) — 씬1과 배경/고양이가 이어짐
    }

    private buildThumb(gameId: TaskType, index: number): void {
        const cx = THUMB_X[gameId];
        const done = sessionStore.isGameCompleted(gameId);

        const thumb = this.add.image(cx, THUMB_Y, THUMB_KEY[gameId])
            .setDisplaySize(THUMB_SIZE, THUMB_SIZE)
            .setAlpha(done ? 0.55 : 1)
            .setInteractive({ useHandCursor: !done });

        this.add.text(cx, THUMB_Y + THUMB_SIZE / 2 + 40, `[${index + 1}] 키로도 선택 가능`, {
            fontSize: '20px', color: '#ffffff',
            stroke: '#00000080', strokeThickness: 3,
        }).setOrigin(0.5);

        if (done) {
            this.add.circle(cx + THUMB_SIZE / 2 - 36, THUMB_Y - THUMB_SIZE / 2 + 36, 34, 0x4ade80)
                .setStrokeStyle(4, 0xffffff);
            this.add.text(cx + THUMB_SIZE / 2 - 36, THUMB_Y - THUMB_SIZE / 2 + 36, '✓', {
                fontSize: '40px', color: '#ffffff', fontStyle: 'bold',
            }).setOrigin(0.5);
            return;
        }

        thumb.on('pointerover', () => this.tweens.add({ targets: thumb, scale: 1.05, duration: 120 }));
        thumb.on('pointerout',  () => this.tweens.add({ targets: thumb, scale: 1.0,  duration: 120 }));
        thumb.on('pointerdown', () => this.selectGame(gameId));
    }

    private selectGame(gameId: TaskType): void {
        if (this.selected) return;
        // 이미 완료한 게임은 재선택 대신 남은 게임 유도 (재플레이 시 데이터 덮어씀 방지)
        if (sessionStore.isGameCompleted(gameId)) return;
        this.selected = true;

        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            this.scene.start(SCENES.CAMERA_CHECK, { gameId });
        });
    }
}
