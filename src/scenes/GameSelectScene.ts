import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { gameRegistry, GAME_ORDER } from '../config/gameRegistry';
import { sessionStore } from '../game/SessionStore';
import type { TaskType } from '../systems/trial/types';

const CARD_W = 460;
const CARD_H = 560;
const CARD_GAP = 60;
const CARD_Y = 520;

const CARD_COLOR: Record<TaskType, number> = {
    selective: 0x3b82f6,
    inhibition: 0xf59e0b,
    interference: 0xef4444,
};

export default class GameSelectScene extends Phaser.Scene {
    private selected = false;

    constructor() {
        super(SCENES.GAME_SELECT);
    }

    create(): void {
        this.selected = false;

        // 인트로에서 새로 진입했고 이미 3게임 완료 상태라면 새 세션 시작
        if (sessionStore.allCompleted()) {
            // 결과를 이미 봤다면 초기화 — ResultScene에서 처음으로 돌아올 때 처리됨
        }

        // 메인화면과 동일한 배경 — Intro→GameSelect 전환 시 디졸브 없이 이어지도록
        this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'main_bg')
            .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55);

        this.add.text(GAME_WIDTH / 2, 130, '오늘의 훈련을 골라보라냥', {
            fontSize: '52px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);
        this.add.text(GAME_WIDTH / 2, 195, '3개를 모두 마치면 나의 집중냥 유형을 알 수 있어요', {
            fontSize: '26px', color: '#94a3b8',
        }).setOrigin(0.5);

        const totalW = 3 * CARD_W + 2 * CARD_GAP;
        const startX = (GAME_WIDTH - totalW) / 2 + CARD_W / 2;

        GAME_ORDER.forEach((gameId, i) => {
            const cx = startX + i * (CARD_W + CARD_GAP);
            this.buildCard(gameId, cx, i);
        });

        // 키보드: 1/2/3 선택, ESC 인트로
        this.input.keyboard?.on('keydown-ONE', () => this.selectGame(GAME_ORDER[0]));
        this.input.keyboard?.on('keydown-TWO', () => this.selectGame(GAME_ORDER[1]));
        this.input.keyboard?.on('keydown-THREE', () => this.selectGame(GAME_ORDER[2]));
        this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.INTRO));
        // 디졸브 없이 즉시 표시 (fadeIn 사용 안 함)
    }

    private buildCard(gameId: TaskType, cx: number, index: number): void {
        const config = gameRegistry[gameId];
        const done = sessionStore.isGameCompleted(gameId);
        const color = CARD_COLOR[gameId];

        const card = this.add.rectangle(cx, CARD_Y, CARD_W, CARD_H, 0x2a3348)
            .setStrokeStyle(4, done ? 0x4ade80 : color, 0.9);

        this.add.rectangle(cx, CARD_Y - CARD_H / 2 + 60, CARD_W, 120, color, done ? 0.35 : 0.85);
        this.add.text(cx, CARD_Y - CARD_H / 2 + 42, config.title, {
            fontSize: '40px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);
        this.add.text(cx, CARD_Y - CARD_H / 2 + 88, config.subtitle, {
            fontSize: '24px', color: '#e2e8f0',
        }).setOrigin(0.5);

        this.add.text(cx, CARD_Y + 10, config.gestureGuide, {
            fontSize: '24px', color: '#cbd5e1', wordWrap: { width: CARD_W - 60 },
            align: 'center',
        }).setOrigin(0.5);

        this.add.text(cx, CARD_Y + CARD_H / 2 - 90, `[${index + 1}] 키로도 선택 가능`, {
            fontSize: '18px', color: '#64748b',
        }).setOrigin(0.5);

        if (done) {
            this.add.text(cx, CARD_Y + CARD_H / 2 - 46, '✓ 완료!', {
                fontSize: '30px', color: '#4ade80', fontStyle: 'bold',
            }).setOrigin(0.5);
        }

        card.setInteractive({ useHandCursor: true });
        card.on('pointerover', () => card.setFillStyle(0x354061));
        card.on('pointerout', () => card.setFillStyle(0x2a3348));
        card.on('pointerdown', () => this.selectGame(gameId));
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
