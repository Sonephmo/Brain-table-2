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
import { recordPlay } from '../systems/auth/AuthService';
import { sessionStore } from '../game/SessionStore';
import { gestureService } from '../input/GestureService';
import { ZoneJudge } from '../input/ZoneJudge';
import {
    ZONE_UP_LEFT, ZONE_UP_RIGHT, ZONE_DOWN_LEFT, ZONE_DOWN_RIGHT,
    ZONE_GESTURES_BY_GAME, type ZoneSpec,
} from '../config/zoneJudgeConfig';
import type { InputMode } from '../systems/trial/types';
import type { IGameRenderer } from '../systems/renderers/IGameRenderer';
import { SimpleStimulusRenderer } from '../systems/renderers/SimpleStimulusRenderer';
import { GameARenderer } from '../systems/renderers/GameARenderer';
import { GameBRenderer } from '../systems/renderers/GameBRenderer';
import { FlankerRenderer } from '../systems/renderers/FlankerRenderer';
import type { GestureEvent, GestureFiredPayload } from '../input/gestures/types';

const PHASE_LABEL: Record<GamePhase, string> = {
    PRE_MEASURE: '준비 운동',
    TRAIN_1: '훈련 1단계',
    TRAIN_2: '훈련 2단계',
    TRAIN_3: '훈련 3단계',
    POST_MEASURE: '마무리 운동',
};

// ARMS_UP/HANDS_DOWN(양손 제스처) 판정 시 두 발이 "동시에" 넘었다고 인정할 허용 시차.
// GestureClassifier.BIMANUAL_SYNC_MS와 동일한 값 — 사람은 양손을 완벽히 같은 프레임에
// 못 움직이므로, 이 시차 이내에 각자 넘었으면 동시로 본다.
const BIMANUAL_SYNC_MS = 350;

// 게임별 인게임 배경음악 (assets/music/Game A/B/C.mp3)
const GAME_MUSIC_KEY: Record<TaskType, string> = {
    selective: 'music_game_a', inhibition: 'music_game_b', interference: 'music_game_c',
};

// placeholder 배경색 (아트 에셋 전 임시) — 배경만 레벨별로 달라진다
const BG_COLORS: Record<string, number> = {
    g1_bg_01: 0x87a8c4, g1_bg_02: 0x9a8f7a, g1_bg_03: 0x8fa87a, g1_bg_04: 0x4a4a5e,
    g2_bg_01: 0x8fb8d0, g2_bg_02: 0xc48a6a, g2_bg_03: 0xc48a6a, g2_bg_04: 0x3a3a52,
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
    private music?: Phaser.Sound.BaseSound;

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
    // ARMS_UP/HANDS_DOWN 판정용 — 각 발이 "마지막으로 개별 조건(선 위/아래)을 만족한 시각".
    // GestureClassifier.lastLeftUpMs 등과 동일한 목적: 두 발이 정확히 같은 프레임에 동시에
    // 넘어야 한다고 요구하면 사람은 그 시차만으로도 판정을 계속 놓친다.
    private lastLeftUpMs = -Infinity;
    private lastRightUpMs = -Infinity;
    private lastLeftDownMs = -Infinity;
    private lastRightDownMs = -Infinity;

    // ── 판정 모드 투 트랙 (인게임 1/2키 전환) ──────────────────────────────────
    // 1번(gesture): 기존 로직 그대로 — GestureClassifier + 발-판정선 교차(checkPawThreshold)
    // 2번(zone):    튜토리얼 로직 그대로 — 화면 고정 구역(타원)에 손 커서가 들어오면 판정
    private judgeMode: InputMode = 'gesture';
    private zoneJudge!: ZoneJudge;
    private zoneOverlay!: Phaser.GameObjects.Graphics;
    private modeText!: Phaser.GameObjects.Text;

    private onGesture = (payload: GestureFiredPayload): void => {
        if (this.ended || this.firedThisTrial) return;
        // 구역 판정 모드에서는 GestureClassifier(mediapipe) 발화를 무시한다 —
        // 키보드 폴백(운영 안전망)은 모드와 무관하게 항상 통과시킨다.
        if (this.judgeMode === 'zone' && payload.source === 'mediapipe') return;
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
        // 판정 모드 초기값: URL ?mode=zone|gesture 우선, 없으면 세션에 저장된 값(게임 간 유지)
        const urlMode = new URLSearchParams(location.search).get('mode');
        this.judgeMode = urlMode === 'zone' ? 'zone'
            : urlMode === 'gesture' ? 'gesture'
            : sessionStore.getInputMode();
    }

    create(): void {
        this.config = gameRegistry[this.gameId];
        this.logger = new TrialLogger();

        this.gameRenderer = this.gameId === 'interference'
            ? new FlankerRenderer(this, this.config, { bgColors: BG_COLORS })
            : this.gameId === 'selective'
                ? new GameARenderer(this, this.config, { bgColors: BG_COLORS })
                : this.gameId === 'inhibition'
                    ? new GameBRenderer(this, this.config, { bgColors: BG_COLORS })
                    : new SimpleStimulusRenderer(this, this.config, { bgColors: BG_COLORS });
        this.gameRenderer.create();

        this.buildHud();
        this.buildHandTracking();

        this.zoneJudge = new ZoneJudge(ZONE_GESTURES_BY_GAME[this.gameId]);
        this.zoneOverlay = this.add.graphics().setDepth(LAYER_DEPTH.GAME_OBJECT - 2);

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
                getInputMode: () => this.judgeMode,
            },
        );

        eventBus.on(Events.GESTURE_FIRED, this.onGesture);

        // 판정 모드 전환: 1키=동작인식(기존), 2키=구역판정(튜토리얼 방식)
        this.input.keyboard?.on('keydown-ONE', () => this.setJudgeMode('gesture'));
        this.input.keyboard?.on('keydown-TWO', () => this.setJudgeMode('zone'));
        // 게임별 인게임 배경음악 — 씬을 나가면(다음 씬 시작 시 shutdown) 멈추고 정리
        const musicKey = GAME_MUSIC_KEY[this.gameId];
        if (this.cache.audio.exists(musicKey)) {
            this.music = this.sound.add(musicKey);
            this.music.play({ loop: true, volume: 0.5 });
        }

        this.events.once('shutdown', () => {
            eventBus.off(Events.GESTURE_FIRED, this.onGesture);
            this.gameRenderer.destroy();
            this.music?.stop();
            this.music?.destroy();
            this.music = undefined;
        });

        this.input.keyboard?.on('keydown-ESC', () => {
            if (!this.ended) this.scene.start(SCENES.GAME_SELECT);
        });

        // 게임이 너무 길 때를 위한 스킵 단축키: 지금까지 쌓인 시행 로그만으로 즉시 채점하고
        // 이 게임의 엔딩으로 넘어간다 (정식 종료와 완전히 동일한 채점/저장 경로 재사용)
        this.input.keyboard?.on('keydown-FIVE', () => {
            if (!this.ended) this.onSessionEnd();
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
        if (this.judgeMode === 'zone') {
            this.updateZoneJudge();
        } else {
            this.checkPawThreshold();
        }
    }

    // ── 판정 모드 2: 구역 판정 (튜토리얼 로직) ─────────────────────────────────

    private setJudgeMode(mode: InputMode): void {
        if (this.judgeMode === mode || this.ended) return;
        this.judgeMode = mode;
        sessionStore.setInputMode(mode); // 같은 세션의 다음 게임에도 유지
        this.zoneJudge.reset();
        this.modeText.setText(this.modeLabel());
        if (mode === 'gesture') this.zoneOverlay.clear();
        // 판정 기준선(모드1 전용 시각물)은 구역 모드에서 숨기고,
        // 모드1로 돌아오면 기존 규칙(Stage 1에서만 표시)을 그대로 복원한다
        const phase = this.sessionRunner.getCurrentPhase();
        this.gameRenderer.setThresholdLineEnabled(
            mode === 'gesture' && phase !== null && PHASES.indexOf(phase) === 0,
        );
    }

    private modeLabel(): string {
        return this.judgeMode === 'zone' ? '판정 2·구역 (1/2 전환)' : '판정 1·동작 (1/2 전환)';
    }

    /** 구역 판정 모드의 프레임 루프 — 오버레이 갱신 + 손 커서의 구역 진입 검사 */
    private updateZoneJudge(): void {
        const pose = gestureService.getLastPose();
        this.drawZoneOverlay(pose ? this.zoneJudge.getZoneStates(pose) : { upLeft: false, upRight: false, downLeft: false, downRight: false });

        if (this.firedThisTrial || !this.currentStimulus) return;
        const fired = this.zoneJudge.update(pose, performance.now());
        if (!fired) return;

        this.firedThisTrial = true;
        this.pulsePaws(fired.gesture);
        // rtOffsetMs: 한손 제스처 확정 대기시간 — RT에서 제외해 "구역 진입 시각" 기준으로 기록
        this.sessionRunner.handleGesture(fired.gesture, fired.rtOffsetMs);
    }

    /** 게임의 활성 제스처에 해당하는 구역들을 튜토리얼과 같은 모양(점선 타원)으로 그린다.
     *  손이 들어와 있는 구역은 초록으로 — 튜토리얼과 동일한 피드백. */
    private drawZoneOverlay(states: { upLeft: boolean; upRight: boolean; downLeft: boolean; downRight: boolean }): void {
        const g = this.zoneOverlay;
        g.clear();
        const active = ZONE_GESTURES_BY_GAME[this.gameId];
        const upActive = active.includes('ARMS_UP') || active.includes('LEFT_RAISE') || active.includes('RIGHT_RAISE');
        const downActive = active.includes('HANDS_DOWN');

        const WAIT = 0x989898, OK = 0x4ade80; // 튜토리얼 ZONE_COLOR와 동일
        if (upActive) {
            this.drawDashedEllipse(g, ZONE_UP_LEFT, states.upLeft ? OK : WAIT);
            this.drawDashedEllipse(g, ZONE_UP_RIGHT, states.upRight ? OK : WAIT);
        }
        if (downActive) {
            this.drawDashedEllipse(g, ZONE_DOWN_LEFT, states.downLeft ? OK : WAIT);
            this.drawDashedEllipse(g, ZONE_DOWN_RIGHT, states.downRight ? OK : WAIT);
        }
    }

    private drawDashedEllipse(g: Phaser.GameObjects.Graphics, z: ZoneSpec, color: number, dashDeg = 16, gapDeg = 12): void {
        g.lineStyle(6, color, 0.9);
        let angle = 0;
        while (angle < 360) {
            const a0 = Phaser.Math.DegToRad(angle);
            const a1 = Phaser.Math.DegToRad(Math.min(angle + dashDeg, 360));
            g.beginPath();
            g.moveTo(z.cx + z.rx * Math.cos(a0), z.cy + z.ry * Math.sin(a0));
            g.lineTo(z.cx + z.rx * Math.cos(a1), z.cy + z.ry * Math.sin(a1));
            g.strokePath();
            angle += dashDeg + gapDeg;
        }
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

        // 판정 모드 표시 (우상단, 시간바 아래) — 1/2키로 전환
        this.modeText = this.add.text(GAME_WIDTH - 24, 78, this.modeLabel(), {
            fontSize: '18px', color: '#94a3b8',
        }).setOrigin(1, 0).setDepth(D + 1);

        this.timeBar = this.add.rectangle(0, 64, GAME_WIDTH, 8, 0xfbbf24, 0.9)
            .setOrigin(0, 0.5).setDepth(D + 1);

        // 제스처 안내 (하단 가장자리, 작게)
        this.add.rectangle(GAME_WIDTH / 2, 1052, GAME_WIDTH, 56, 0x000000, 0.35).setDepth(D);
        this.add.text(GAME_WIDTH / 2, 1052, this.config.gestureGuide, {
            fontSize: '24px', color: '#e2e8f0',
        }).setOrigin(0.5).setDepth(D + 1);

        // Game A/B/C 전용 — 각 게임 Code.md 지정 "Stage N" + 초 단위 카운트다운 대형 HUD.
        // 좌표는 게임마다 다름(중심좌표로 환산, font-size는 title 128px/timer 96px 공통):
        //   A: title y=93  timer y=213  (검정 글자)
        //   B: title y=125 timer y=253  (검정 글자)
        //   C: title y=84  timer y=212  (흰 글자)
        // 위 작은 phaseText와 내용이 겹치므로 대형 HUD 사용 시 phaseText를 숨긴다.
        const HUD_SPEC: Partial<Record<TaskType, { color: string; titleY: number; timerY: number }>> = {
            selective: { color: '#000000', titleY: 93, timerY: 213 },
            inhibition: { color: '#000000', titleY: 125, timerY: 253 },
            interference: { color: '#ffffff', titleY: 84, timerY: 212 },
        };
        const hud = HUD_SPEC[this.gameId];
        if (hud) {
            this.phaseText.setVisible(false);

            this.stageText = this.add.text(GAME_WIDTH / 2, hud.titleY, '', {
                fontFamily: 'NeoDunggeunmo', fontSize: '128px', color: hud.color, fontStyle: 'bold', align: 'center',
            }).setOrigin(0.5).setDepth(D + 1).setShadow(0, 4, 'rgba(0,0,0,0.25)', 4);

            this.stageTimeText = this.add.text(GAME_WIDTH / 2, hud.timerY, '', {
                fontFamily: 'NeoDunggeunmo', fontSize: '96px', color: hud.color, fontStyle: 'bold', align: 'center',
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

        const now = performance.now();
        let crossed = false;
        switch (expected) {
            case 'ARMS_UP': {
                // 각 발이 "지금" 선 위에 있는지 먼저 보고, 만족한 시각을 기록한다.
                // 두 발이 BIMANUAL_SYNC_MS 이내에 각자 넘었으면 동시로 인정한다(완전히 같은
                // 프레임에 동시에 넘어야 한다는 요구를 완화 — GestureClassifier와 동일한 처리).
                if (leftY !== null && leftY < lineY) this.lastLeftUpMs = now;
                if (rightY !== null && rightY < lineY) this.lastRightUpMs = now;
                crossed = (now - this.lastLeftUpMs) <= BIMANUAL_SYNC_MS &&
                          (now - this.lastRightUpMs) <= BIMANUAL_SYNC_MS;
                break;
            }
            case 'HANDS_DOWN': {
                if (leftY !== null && leftY > lineY) this.lastLeftDownMs = now;
                if (rightY !== null && rightY > lineY) this.lastRightDownMs = now;
                crossed = (now - this.lastLeftDownMs) <= BIMANUAL_SYNC_MS &&
                          (now - this.lastRightDownMs) <= BIMANUAL_SYNC_MS;
                break;
            }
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
        // 판정 기준선(모드1 전용)은 Stage 1(사전측정)에서만 — 구역 모드에서는 항상 숨김
        this.gameRenderer.setThresholdLineEnabled(this.judgeMode === 'gesture' && PHASES.indexOf(phase) === 0);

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
        this.zoneJudge.reset(); // 구역 판정도 동일하게 재무장 (중립 확인 필요)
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
        const good = row.responseType === 'correct' || row.responseType === 'no_response_correct';
        // 정답/오답 효과음 — 시각 피드백과 같은 판정 기준, 볼륨은 작게(0.25)
        const sfxKey = good ? 'sfx_good' : 'sfx_miss';
        if (this.cache.audio.exists(sfxKey)) this.sound.play(sfxKey, { volume: 0.25 });
        if (good) {
            this.correctCount++;
            this.correctText.setText(`○ ${this.correctCount}`);
        }
    }

    private onSessionEnd(): void {
        this.ended = true;
        // update()가 멈추면 발 커서/구역 오버레이가 마지막 상태로 얼어붙으므로 정리한다
        this.leftPaw.setVisible(false);
        this.rightPaw.setVisible(false);
        this.zoneOverlay.clear();
        const result = buildGameResult(
            this.gameId,
            this.logger.getFullLog(),
            this.sessionRunner.getHighestLevelReached(),
            sessionStore.getNickname(),
        );
        sessionStore.recordGameResult(result);
        // 사용자 입력값(시행 로그) 저장: 로컬 data/ 폴더 CSV·JSON + Supabase (백그라운드, 실패해도 진행)
        dataExporter.exportGameResult(result).catch(err => console.warn('[CognitiveGameScene] 데이터 저장 실패:', err));
        // 메인화면 환영 UI("마지막 플레이") 갱신용 — 로컬 계정 기록 (백그라운드, 실패해도 진행)
        recordPlay(sessionStore.getNickname(), this.gameId).catch(() => { /* AuthService 내부에서 이미 warn 처리 */ });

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
            // 3게임 공용 엔딩(SessionEndingScene) — 배경 3초 노출 후 3개 도메인 점수
            // 오버레이 표시, 그 씬이 게임 선택/최종 리포트로의 분기까지 직접 처리한다.
            this.scene.start(SCENES.SESSION_ENDING, { gameId: this.gameId });
        });
    }
}
