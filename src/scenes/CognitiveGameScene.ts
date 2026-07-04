import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, LAYER_DEPTH } from '../game/constants';
import { eventBus, Events } from '../game/eventBus';
import { gameRegistry } from '../config/gameRegistry';
import { PHASES, PHASE_DURATION_MS } from '../config/sessionConfig';
import type { GameConfigV2 } from '../config/types';
import type { GamePhase, StimulusDef, TaskType, TrialLogRow } from '../systems/trial/types';
import { TrialLogger } from '../systems/trial/TrialLogger';
import { SessionRunner } from '../systems/session/SessionRunner';
import { buildGameResult } from '../systems/report/ReportBuilder';
import { sessionStore } from '../game/SessionStore';
import { gestureService } from '../input/GestureService';
import type { IGameRenderer } from '../systems/renderers/IGameRenderer';
import { SimpleStimulusRenderer } from '../systems/renderers/SimpleStimulusRenderer';
import { FlankerRenderer } from '../systems/renderers/FlankerRenderer';
import type { GestureFiredPayload } from '../input/gestures/types';

const PHASE_LABEL: Record<GamePhase, string> = {
    PRE_MEASURE: '준비 운동',
    TRAIN_1: '훈련 1단계',
    TRAIN_2: '훈련 2단계',
    TRAIN_3: '훈련 3단계',
    POST_MEASURE: '마무리 운동',
};

// placeholder 배경색 (아트 에셋 전 임시) — 배경만 레벨별로 달라진다
const BG_COLORS: Record<string, number> = {
    g1_bg_day: 0x87a8c4, g1_bg_wall: 0x9a8f7a, g1_bg_dark: 0x4a4a5e,
    g2_bg_clear: 0x8fb8d0, g2_bg_sunset: 0xc48a6a, g2_bg_night: 0x3a3a52,
    g3_bg_entrance: 0x8a9a7a, g3_bg_roof: 0x7a8aa0, g3_bg_wall: 0x9a8a70, g3_bg_alley: 0x5a5a6a,
};

export default class CognitiveGameScene extends Phaser.Scene {
    private gameId: TaskType = 'selective';
    private config!: GameConfigV2;
    private gameRenderer!: IGameRenderer;
    private logger!: TrialLogger;
    private sessionRunner!: SessionRunner;
    private timeScale = 1;
    private ended = false;

    // HUD
    private phaseText!: Phaser.GameObjects.Text;
    private levelText!: Phaser.GameObjects.Text;
    private correctText!: Phaser.GameObjects.Text;
    private timeBar!: Phaser.GameObjects.Rectangle;
    private correctCount = 0;

    private onGesture = (payload: GestureFiredPayload): void => {
        if (!this.ended) this.sessionRunner.handleGesture(payload.gesture);
    };

    constructor() {
        super(SCENES.COGNITIVE_GAME);
    }

    init(data: { gameId?: TaskType }): void {
        this.gameId = data.gameId ?? 'selective';
        this.ended = false;
        this.correctCount = 0;
        // 개발/테스트용 시간 가속: ?ts=20 → 세션 10초에 완주
        this.timeScale = Number(new URLSearchParams(location.search).get('ts') ?? '1') || 1;
    }

    create(): void {
        this.config = gameRegistry[this.gameId];
        this.logger = new TrialLogger();

        this.gameRenderer = this.gameId === 'interference'
            ? new FlankerRenderer(this, this.config, { bgColors: BG_COLORS })
            : new SimpleStimulusRenderer(this, this.config, { bgColors: BG_COLORS });
        this.gameRenderer.create();

        this.buildHud();

        this.sessionRunner = new SessionRunner(
            this.config,
            sessionStore.getIds(),
            this.logger,
            {
                onPhaseStart: (phase, level) => this.onPhaseStart(phase, level),
                onStimulusShown: (s) => this.onStimulusShown(s),
                onTrialLogged: (row) => this.onTrialLogged(row),
                onLevelChanged: (_from, to) => this.levelText.setText(`난이도 ${to}`),
                onSessionEnd: () => this.onSessionEnd(),
            },
        );

        eventBus.on(Events.GESTURE_FIRED, this.onGesture);
        this.events.once('shutdown', () => {
            eventBus.off(Events.GESTURE_FIRED, this.onGesture);
            this.gameRenderer.destroy();
        });

        this.input.keyboard?.on('keydown-ESC', () => {
            if (!this.ended) this.scene.start(SCENES.GAME_SELECT);
        });

        this.cameras.main.fadeIn(300, 0, 0, 0);
        this.sessionRunner.start();
    }

    update(_time: number, delta: number): void {
        if (this.ended) return;
        this.sessionRunner.update(delta * this.timeScale);

        // 구간 남은시간 바 (상단 가장자리, 지침: 점수 UI 화면 가장자리)
        const remain = this.sessionRunner.getPhaseRemainingMs();
        this.timeBar.setSize(GAME_WIDTH * (remain / PHASE_DURATION_MS), 8);
    }

    private buildHud(): void {
        const D = LAYER_DEPTH.GAMEPLAY_UI;
        this.add.rectangle(GAME_WIDTH / 2, 30, GAME_WIDTH, 60, 0x000000, 0.35).setDepth(D);

        this.add.text(24, 18, `${this.config.title}`, {
            fontSize: '26px', color: '#ffffff', fontStyle: 'bold',
        }).setDepth(D + 1);

        this.phaseText = this.add.text(240, 18, '', {
            fontSize: '24px', color: '#fbbf24',
        }).setDepth(D + 1);

        this.levelText = this.add.text(GAME_WIDTH / 2, 18, '', {
            fontSize: '22px', color: '#a5b4fc',
        }).setOrigin(0.5, 0).setDepth(D + 1);

        this.correctText = this.add.text(GAME_WIDTH - 24, 18, '○ 0', {
            fontSize: '26px', color: '#4ade80', fontStyle: 'bold',
        }).setOrigin(1, 0).setDepth(D + 1);

        this.timeBar = this.add.rectangle(0, 64, GAME_WIDTH, 8, 0xfbbf24, 0.9)
            .setOrigin(0, 0.5).setDepth(D + 1);

        // 제스처 안내 (하단 가장자리, 작게)
        this.add.rectangle(GAME_WIDTH / 2, 1052, GAME_WIDTH, 56, 0x000000, 0.35).setDepth(D);
        this.add.text(GAME_WIDTH / 2, 1052, this.config.gestureGuide, {
            fontSize: '24px', color: '#e2e8f0',
        }).setOrigin(0.5).setDepth(D + 1);
    }

    private onPhaseStart(phase: GamePhase, level: number): void {
        this.phaseText.setText(`${PHASE_LABEL[phase]} (${PHASES.indexOf(phase) + 1}/5)`);
        this.levelText.setText(level > 0 ? `난이도 ${level}` : '');
        this.gameRenderer.setLevel(level);

        // 구간 전환 배너 — 진행은 멈추지 않고 짧게 표시
        const banner = this.add.text(GAME_WIDTH / 2, 160, PHASE_LABEL[phase], {
            fontSize: '48px', color: '#ffffff', fontStyle: 'bold',
            backgroundColor: '#00000088', padding: { x: 24, y: 10 },
        }).setOrigin(0.5).setDepth(LAYER_DEPTH.MODAL_UI).setAlpha(0);
        this.tweens.add({
            targets: banner, alpha: 1, duration: 200, yoyo: true, hold: 900,
            onComplete: () => banner.destroy(),
        });
    }

    private onStimulusShown(_s: StimulusDef): void {
        gestureService.reset(); // 새 트라이얼마다 제스처 재무장
        this.gameRenderer.showStimulus(_s);
    }

    private onTrialLogged(row: TrialLogRow): void {
        eventBus.emit(Events.TRIAL_LOGGED, row); // DebugOverlay 등 표시용
        this.gameRenderer.showFeedback(row);
        if (row.responseType === 'correct' || row.responseType === 'no_response_correct') {
            this.correctCount++;
            this.correctText.setText(`○ ${this.correctCount}`);
        }
    }

    private onSessionEnd(): void {
        this.ended = true;
        const result = buildGameResult(
            this.gameId,
            this.logger.getFullLog(),
            this.sessionRunner.getHighestLevelReached(),
        );
        sessionStore.recordGameResult(result);

        this.cameras.main.fadeOut(400, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            this.scene.start(SCENES.ENDING, { gameId: this.gameId });
        });
    }
}
