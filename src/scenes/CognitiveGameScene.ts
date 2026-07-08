import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../game/constants';
import { eventBus, Events } from '../game/eventBus';
import { gameRegistry } from '../config/gameRegistry';
import { PHASES, PHASE_DURATION_MS } from '../config/sessionConfig';
import type { GameConfigV2 } from '../config/types';
import type { GamePhase, StimulusDef, TaskType, TrialLogRow } from '../systems/trial/types';
import { TrialLogger } from '../systems/trial/TrialLogger';
import { SessionRunner } from '../systems/session/SessionRunner';
import { buildGameResult } from '../systems/report/ReportBuilder';
import { dataExporter } from '../systems/report/DataExporter';
import { sessionStore } from '../game/SessionStore';
import { gestureService } from '../input/GestureService';
import type { IGameRenderer } from '../systems/renderers/IGameRenderer';
import { SimpleStimulusRenderer } from '../systems/renderers/SimpleStimulusRenderer';
import { FlankerRenderer } from '../systems/renderers/FlankerRenderer';
import type { GestureEvent, GestureFiredPayload } from '../input/gestures/types';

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

    // Game C(사냥하기) 전용 — Code.md(assets/Game C/Ingame) 지정 "Stage N / 남은 초" 대형 HUD
    private stageText?: Phaser.GameObjects.Text;
    private stageTimeText?: Phaser.GameObjects.Text;

    // 손 트래킹 확인용 — 좌/우 손목 위치에 고양이 발 표시 (판정 체감 문제 디버깅용)
    private leftPaw!: Phaser.GameObjects.Image;
    private rightPaw!: Phaser.GameObjects.Image;

    // 하드코딩 판정: 화면에 그려진 고양이 발이 화면에 그려진 판정선을 실제로 넘었는지를
    // 직접 검사한다 — GestureClassifier의 신체 기준 판정과 별개로, "눈에 보이는 대로" 판정되게
    // 만들어서 "화면에선 넘는 게 보이는데 판정이 안 된다"는 불일치를 원천적으로 없앤다.
    private currentStimulus: StimulusDef | null = null;
    private firedThisTrial = false;
    // 자극 제시 순간 고정된 판정선(정규화 y) — ThresholdLine이 화면에 그리는 선과 동일한 값.
    // 매 프레임 다시 계산하면 내부 기준선 드리프트 때문에 "보이는 선"과 "실제 판정선"이
    // 어긋나므로, 시행 시작 때 한 번 고정해서 눈에 보이는 그 선으로만 판정한다.
    private trialThresholdY: number | null = null;
    // LEFT_RAISE/RIGHT_RAISE 판정 시 "반대손은 같이 안 올라갔는지" 확인용 반대쪽 raise 기준선.
    // 이게 없으면 양손을 다 드는 실수(ARMS_UP)를 해도 낮은 쪽 raise 기준선을 먼저 넘어서
    // 한손만 든 정답으로 잘못 인정돼버린다.
    private otherHandThresholdY: number | null = null;
    // 엣지 트리거: 직전 시행에서 든 손을 안 내리고 있으면 시행 시작 순간 발이 이미 선 너머라
    // 즉시 발화(RT≈0 → anticipatory) → 그 시행의 반응권을 소진해 진짜 반응이 무시된다.
    // 시행 시작 후 발이 선 안쪽(대기 영역)에 있는 걸 한 번 확인해야만 "넘음"을 인정한다.
    private pawArmed = false;

    private onGesture = (payload: GestureFiredPayload): void => {
        if (this.ended || this.firedThisTrial) return;
        this.firedThisTrial = true;
        this.pulsePaws(payload.gesture);
        this.sessionRunner.handleGesture(payload.gesture);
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
        this.buildHandTracking();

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
        this.sessionRunner.reportPoseVisible(!!gestureService.getLastPose()?.visible);
        this.sessionRunner.update(delta * this.timeScale);

        // 구간 남은시간 바 (상단 가장자리, 지침: 점수 UI 화면 가장자리)
        const remain = this.sessionRunner.getPhaseRemainingMs();
        this.timeBar.setSize(GAME_WIDTH * (remain / PHASE_DURATION_MS), 8);

        this.stageTimeText?.setText(`${Math.ceil(remain / 1000)}`);

        this.updateHandTracking();
        this.checkPawThreshold();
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

        // Game C(사냥하기) 전용 — Code.md 지정 "Stage N" + 초 단위 카운트다운 대형 HUD.
        // 위 작은 phaseText와 내용이 겹치므로 Game C에서는 phaseText를 숨긴다.
        if (this.gameId === 'interference') {
            this.phaseText.setVisible(false);

            this.stageText = this.add.text(GAME_WIDTH / 2, 84, '', {
                fontFamily: 'NeoDunggeunmo', fontSize: '96px', color: '#ffffff', fontStyle: 'bold', align: 'center',
            }).setOrigin(0.5).setDepth(D + 1).setShadow(0, 4, 'rgba(0,0,0,0.25)', 4);

            this.stageTimeText = this.add.text(GAME_WIDTH / 2, 212, '', {
                fontFamily: 'NeoDunggeunmo', fontSize: '72px', color: '#ffffff', fontStyle: 'bold', align: 'center',
            }).setOrigin(0.5).setDepth(D + 1).setShadow(0, 4, 'rgba(0,0,0,0.25)', 4);
        }
    }

    // 좌/우 손목 위치에 고양이 발을 그려서 실제로 손이 어디로 트래킹되는지 눈으로 확인할 수 있게 한다.
    // (제스처 판정이 왜 안 먹히는지 체감/디버깅하기 쉽도록 — 카메라 실패 시엔 그냥 숨겨둔 채로 둔다)
    private buildHandTracking(): void {
        const D = LAYER_DEPTH.HAND_CURSOR;
        this.leftPaw = this.add.image(-200, -200, 'cursor_idle')
            .setDisplaySize(120, 120).setDepth(D).setVisible(false);
        this.rightPaw = this.add.image(-200, -200, 'cursor_idle')
            .setDisplaySize(120, 120).setDepth(D).setFlipX(true).setVisible(false);
    }

    private updateHandTracking(): void {
        const pose = gestureService.getLastPose();

        if (pose?.visible && pose.leftWrist) {
            this.leftPaw.setPosition(pose.leftWrist.x * GAME_WIDTH, pose.leftWrist.y * GAME_HEIGHT).setVisible(true);
        } else {
            this.leftPaw.setVisible(false);
        }

        if (pose?.visible && pose.rightWrist) {
            this.rightPaw.setPosition(pose.rightWrist.x * GAME_WIDTH, pose.rightWrist.y * GAME_HEIGHT).setVisible(true);
        } else {
            this.rightPaw.setVisible(false);
        }
    }

    /**
     * 하드코딩 판정: 이번 시행이 기대하는 반응의 판정선(y좌표, ThresholdLine과 동일 계산식)을
     * 화면에 그려진 고양이 발이 실제로 넘었는지 직접 검사한다. 넘었으면 그 시행이 기대하는
     * 제스처를 그대로 확정 발화한다 — GestureClassifier가 무슨 제스처로 분류하든 상관없이,
     * "발이 선을 넘는 게 보이면 그게 정답"이 되도록 만든 것. 대신 오답 제스처 자체를 구분해
     * 잡아내지는 못한다(넘으면 무조건 기대 반응으로 처리) — 판정 신뢰도가 확인되기 전까지의
     * 임시 조치.
     */
    private checkPawThreshold(): void {
        if (this.firedThisTrial || !this.currentStimulus) return;
        const expected = this.currentStimulus.expectedResponse;
        if (expected === 'WITHHOLD') return;

        // 자극 제시 순간 고정된 선을 사용 — 그 순간 포즈가 안 잡혀 null이었으면 여기서 지연 계산
        if (this.trialThresholdY === null) {
            this.trialThresholdY = gestureService.getThresholdY(expected as GestureEvent);
            if (this.trialThresholdY === null) return;
        }
        const lineY = this.trialThresholdY * GAME_HEIGHT;

        const leftY = this.leftPaw.visible ? this.leftPaw.y : null;
        const rightY = this.rightPaw.visible ? this.rightPaw.y : null;

        let crossed = false;
        switch (expected) {
            case 'ARMS_UP':
                crossed = leftY !== null && rightY !== null && leftY < lineY && rightY < lineY;
                break;
            case 'HANDS_DOWN':
                crossed = leftY !== null && rightY !== null && leftY > lineY && rightY > lineY;
                break;
            case 'LEFT_RAISE': {
                // 오른손도 자기 raise 기준선을 넘었다면(=양손을 다 든 것, ARMS_UP 오반응) "왼손만 든 것"이 아니다.
                if (this.otherHandThresholdY === null) this.otherHandThresholdY = gestureService.getThresholdY('RIGHT_RAISE');
                const otherRaised = this.otherHandThresholdY !== null && rightY !== null && rightY < this.otherHandThresholdY * GAME_HEIGHT;
                crossed = leftY !== null && leftY < lineY && !otherRaised;
                break;
            }
            case 'RIGHT_RAISE': {
                if (this.otherHandThresholdY === null) this.otherHandThresholdY = gestureService.getThresholdY('LEFT_RAISE');
                const otherRaised = this.otherHandThresholdY !== null && leftY !== null && leftY < this.otherHandThresholdY * GAME_HEIGHT;
                crossed = rightY !== null && rightY < lineY && !otherRaised;
                break;
            }
        }

        // 엣지 트리거: 발이 선 안쪽(대기 영역)에 있는 걸 확인한 뒤의 "넘는 순간"만 인정.
        // 시행 시작부터 계속 선 너머였던 경우(직전 시행의 손을 안 내림)는 내렸다 다시 넘어야 한다.
        if (!crossed) {
            this.pawArmed = true;
            return;
        }
        if (!this.pawArmed) return;

        this.firedThisTrial = true;
        this.pulsePaws(expected);
        this.sessionRunner.handleGesture(expected);
    }

    /** 반응이 등록된 순간 해당 발을 즉시 반짝여서 "인식됐다"는 확인을 준다
     *  (GOOD/MISS 판정 표시는 시행이 끝나야 나오므로, 그때까지 손을 든 채 기다리지 않도록) */
    private pulsePaws(gesture: GestureEvent): void {
        const paws: Phaser.GameObjects.Image[] =
            gesture === 'LEFT_RAISE' ? [this.leftPaw]
            : gesture === 'RIGHT_RAISE' ? [this.rightPaw]
            : [this.leftPaw, this.rightPaw];
        for (const paw of paws) {
            paw.setTint(0x4ade80);
            this.tweens.add({
                targets: paw,
                scale: { from: paw.scale * 1.45, to: paw.scale },
                duration: 220,
                ease: 'Back.easeOut',
                onComplete: () => paw.clearTint(),
            });
        }
    }

    private onPhaseStart(phase: GamePhase, level: number): void {
        this.phaseText.setText(`${PHASE_LABEL[phase]} (${PHASES.indexOf(phase) + 1}/5)`);
        this.stageText?.setText(`Stage ${PHASES.indexOf(phase) + 1}`);
        this.levelText.setText(level > 0 ? `난이도 ${level}` : '');
        this.gameRenderer.setLevel(level);
        // 판정 기준선은 Stage 1(사전측정)에서만 보여주고 이후 단계에서는 숨긴다
        this.gameRenderer.setThresholdLineEnabled(PHASES.indexOf(phase) === 0);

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
        this.currentStimulus = _s;
        this.firedThisTrial = false;
        this.pawArmed = false; // 발이 선 안쪽에 있는 걸 확인해야 무장 (엣지 트리거)
        gestureService.reset(); // 새 트라이얼마다 제스처 재무장
        // 판정선을 지금 이 순간 값으로 고정 — 화면에 그려지는 ThresholdLine과 같은 값이라
        // "보이는 선을 넘으면 판정"이 시행 내내 정확히 성립한다
        this.trialThresholdY = _s.expectedResponse !== 'WITHHOLD'
            ? gestureService.getThresholdY(_s.expectedResponse as GestureEvent)
            : null;
        this.otherHandThresholdY = null;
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
        // update()가 멈추면 발 커서가 마지막 위치에 얼어붙은 채 남으므로 숨긴다
        this.leftPaw.setVisible(false);
        this.rightPaw.setVisible(false);
        const result = buildGameResult(
            this.gameId,
            this.logger.getFullLog(),
            this.sessionRunner.getHighestLevelReached(),
        );
        sessionStore.recordGameResult(result);
        // 사용자 입력값(시행 로그) 저장: 로컬 data/ 폴더 CSV·JSON + Supabase (백그라운드, 실패해도 진행)
        dataExporter.exportGameResult(result).catch(err => console.warn('[CognitiveGameScene] 데이터 저장 실패:', err));

        // Game C(사냥하기)는 "끝!" 배너를 잠깐 보여준 뒤 엔딩으로 전환
        if (this.gameId === 'interference' && this.textures.exists('g3_ingame_end')) {
            this.showEndBanner(() => this.transitionToEnding());
        } else {
            this.transitionToEnding();
        }
    }

    private showEndBanner(onDone: () => void): void {
        const fx = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'g3_ingame_end')
            .setAlpha(0).setScale(0.7).setDepth(LAYER_DEPTH.MODAL_UI);
        this.tweens.add({
            targets: fx,
            alpha: { from: 0, to: 1 }, scale: { from: 0.7, to: 1 },
            duration: 260, ease: 'Back.easeOut',
            onComplete: () => {
                this.time.delayedCall(700, () => {
                    this.tweens.add({
                        targets: fx, alpha: 0, duration: 250,
                        onComplete: () => { fx.destroy(); onDone(); },
                    });
                });
            },
        });
    }

    private transitionToEnding(): void {
        this.cameras.main.fadeOut(400, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            // Game C(사냥하기)는 기존 엔딩(고양이 리액션→중간/최종 결과화면)을 전부
            // 건너뛰고 전용 엔딩(GameCEndingScene)으로 간다 — 그 씬이 게임 선택/최종
            // 리포트로의 분기까지 직접 처리한다.
            if (this.gameId === 'interference') {
                this.scene.start(SCENES.GAME_C_ENDING);
            } else {
                this.scene.start(SCENES.ENDING, { gameId: this.gameId });
            }
        });
    }
}
