import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import type { TaskType } from '../systems/trial/types';

const FONT = 'NeoDunggeunmo';
const BG_SOLO_MS = 3000;   // 배경만 단독으로 보이는 시간
const REVEAL_GAP_MS = 500; // 요소별 등장 간격
const COUNTDOWN_START_S = 5;

// Code.md(assets/Game C/Ending) 좌표 → 중심좌표로 환산 (컨테이너 left531 top206 오프셋 포함)
// 오버레이 패널 자체는 3게임 공용 — 배경 그림만 게임별로 다르다.
const PANEL = { cx: 960, cy: 541, w: 765, h: 669 };
const TITLE_Y = 256;
const ROW_X = 599; // Selective/Inhibition/Interference 왼쪽 정렬 시작 x
const ROW_Y = { selective: 330, inhibition: 463, interference: 596 };
const COUNTDOWN_Y = 782;

const DOMAIN_ROWS: { taskType: TaskType; label: string }[] = [
    { taskType: 'selective',    label: 'Selective' },
    { taskType: 'inhibition',   label: 'Inhibition' },
    { taskType: 'interference', label: 'Interference' },
];

// 게임별 엔딩 배경 — 실제 아트(assetKey)가 로드돼 있으면 이미지를, 없으면 이 색으로 대체
const ENDING_BG: Record<TaskType, { key: string; fallbackColor: number }> = {
    selective:    { key: 'g1_ending_bg', fallbackColor: 0x2d3548 },
    inhibition:   { key: 'g2_ending_bg', fallbackColor: 0xc9a86a },
    interference: { key: 'g3_ending_bg', fallbackColor: 0x8a5a44 },
};

/**
 * 게임 1개 종료 시 공용으로 쓰는 엔딩 — 원래 Game C(사냥하기) 전용이었던
 * assets/Game C/Ending/Code.md 오버레이 패턴을 3게임 모두에 적용한다(기존
 * EndingScene의 고양이 리액션 화면은 이걸로 완전히 대체됨).
 * 배경 3초 단독 노출 → 오버레이 패널 → 요소별 0.5초 간격 위→아래 등장
 * (결과 / Selective / Inhibition / Interference / "N초후 메인으로 이동합니다")
 * → 5초 카운트다운 → 게임 선택 화면(또는 3게임 모두 끝났으면 최종 유형 리포트)으로 이동.
 */
export default class SessionEndingScene extends Phaser.Scene {
    private gameId: TaskType = 'selective';
    private countdownText?: Phaser.GameObjects.Text;
    private countdownEvent?: Phaser.Time.TimerEvent;
    private music?: Phaser.Sound.BaseSound;

    constructor() {
        super(SCENES.SESSION_ENDING);
    }

    init(data: { gameId?: TaskType }): void {
        this.gameId = data.gameId ?? 'selective';
    }

    create(): void {
        const bg = ENDING_BG[this.gameId];
        if (this.textures.exists(bg.key)) {
            this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, bg.key)
                .setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(LAYER_DEPTH.BACKGROUND);
        } else {
            this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, bg.fallbackColor)
                .setDepth(LAYER_DEPTH.BACKGROUND);
        }

        if (this.cache.audio.exists('music_ending')) {
            this.music = this.sound.add('music_ending');
            this.music.play({ volume: 0.5 });
        }
        this.events.once('shutdown', () => {
            this.music?.stop();
            this.music?.destroy();
            this.music = undefined;
        });

        this.cameras.main.fadeIn(400, 0, 0, 0);
        this.time.delayedCall(BG_SOLO_MS, () => this.showOverlay());
    }

    private showOverlay(): void {
        const D = LAYER_DEPTH.ENDING;

        const panel = this.add.graphics().setDepth(D);
        panel.fillStyle(0x000000, 0.8);
        panel.fillRoundedRect(
            PANEL.cx - PANEL.w / 2, PANEL.cy - PANEL.h / 2, PANEL.w, PANEL.h, 5,
        );

        // 위에서부터 0.5초 간격으로 등장할 요소들 (결과 → 3개 도메인 점수 → 카운트다운 문구)
        const reveal: (() => Phaser.GameObjects.GameObject)[] = [
            () => this.add.text(PANEL.cx, TITLE_Y, '결과', {
                fontFamily: FONT, fontSize: '36px', color: '#ffffff', fontStyle: 'bold', align: 'center',
            }).setOrigin(0.5).setDepth(D + 1),
            ...DOMAIN_ROWS.map(({ taskType, label }) => () => this.buildScoreRow(taskType, label, D + 1)),
            () => {
                this.countdownText = this.add.text(PANEL.cx, COUNTDOWN_Y, this.countdownLabel(COUNTDOWN_START_S), {
                    fontFamily: FONT, fontSize: '36px', color: '#ffffff', fontStyle: 'bold', align: 'center',
                }).setOrigin(0.5).setDepth(D + 1);
                return this.countdownText;
            },
        ];

        reveal.forEach((build, i) => {
            this.time.delayedCall(i * REVEAL_GAP_MS, () => {
                const obj = build() as Phaser.GameObjects.Text;
                obj.setAlpha(0);
                this.tweens.add({ targets: obj, alpha: 1, duration: 250, ease: 'Sine.easeOut' });
            });
        });

        // 마지막 요소(카운트다운 문구)까지 다 뜬 뒤 카운트다운 시작
        this.time.delayedCall((reveal.length - 1) * REVEAL_GAP_MS + 300, () => this.startCountdown());
    }

    private buildScoreRow(taskType: TaskType, label: string, depth: number): Phaser.GameObjects.Text {
        const result = sessionStore.getResult(taskType);
        const scoreText = result ? `${Math.round(result.score)}` : '-';
        return this.add.text(ROW_X, ROW_Y[taskType], `${label}  ${scoreText}`, {
            fontFamily: FONT, fontSize: '48px', color: '#ffffff',
        }).setOrigin(0, 0.5).setDepth(depth);
    }

    private countdownLabel(sec: number): string {
        return `${sec}초후 메인으로 이동합니다`;
    }

    private startCountdown(): void {
        let remaining = COUNTDOWN_START_S;
        this.countdownEvent = this.time.addEvent({
            delay: 1000,
            repeat: COUNTDOWN_START_S - 1,
            callback: () => {
                remaining--;
                this.countdownText?.setText(this.countdownLabel(Math.max(remaining, 0)));
                if (remaining <= 0) this.finish();
            },
        });
    }

    private finish(): void {
        this.countdownEvent?.remove();
        this.cameras.main.fadeOut(400, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            if (sessionStore.allCompleted()) {
                this.scene.start(SCENES.RESULT, { gameId: this.gameId });
            } else {
                this.scene.start(SCENES.GAME_SELECT);
            }
        });
    }
}
