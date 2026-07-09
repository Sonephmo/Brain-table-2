import type { GestureEvent } from '../../input/gestures/types';
import type { BlockStats, GamePhase, InputMode, StimulusDef, TrialLogRow } from '../trial/types';
import type { GameConfigV2 } from '../../config/types';
import { FixedScriptProvider, RandomPoolProvider, type IStimulusProvider } from '../trial/providers';
import { TrialRunner } from '../trial/TrialRunner';
import type { TrialLogger } from '../trial/TrialLogger';
import { AdaptiveDifficultyController, type LevelDecision } from './AdaptiveDifficultyController';
import { PHASES, PHASE_DURATION_MS, TRIALS_PER_PHASE, ADAPTIVE_MIN_LEVEL } from '../../config/sessionConfig';

export interface BlockDecisionRecord {
    phase: GamePhase;
    level: number;
    stats: BlockStats;
    decision: LevelDecision | null; // 측정 구간은 null
}

export interface SessionCallbacks {
    onPhaseStart?(phase: GamePhase, level: number): void;
    onPhaseEnd?(record: BlockDecisionRecord): void;
    onLevelChanged?(from: number, to: number): void;
    onStimulusShown?(stimulus: StimulusDef, trialIndex: number, phase: GamePhase): void;
    onTrialLogged?(row: TrialLogRow): void;
    onSessionEnd?(): void;
    /** 현재 판정 모드 — 시행 로그의 input_mode 컬럼에 기록 (미지정 시 'gesture') */
    getInputMode?(): InputMode;
}

const TRAIN_PHASES: ReadonlySet<GamePhase> = new Set(['TRAIN_1', 'TRAIN_2', 'TRAIN_3']);

/**
 * 한 게임 세션 전체(사전측정→훈련1→훈련2→훈련3→사후측정, 각 40초 gap 없이)를 진행한다.
 * - 측정 구간: 항상 level 0의 고정 스크립트 (사전=사후 완전 동일 시퀀스)
 * - 훈련 구간: TRAIN_1은 항상 level 1로 시작, 이후는 직전 블록 수행 기준으로 상승/유지/하향
 */
export class SessionRunner {
    private config: GameConfigV2;
    private logger: TrialLogger;
    private adaptive: AdaptiveDifficultyController;
    private callbacks: SessionCallbacks;
    private ids: { participantId: string; sessionId: string };
    private rng: () => number;

    private phaseIndex = -1;
    private currentLevel = ADAPTIVE_MIN_LEVEL;
    private highestLevelReached = ADAPTIVE_MIN_LEVEL;
    private runner: TrialRunner | null = null;
    private sessionElapsedMs = 0;
    private finished = false;
    private decisions: BlockDecisionRecord[] = [];

    constructor(
        config: GameConfigV2,
        ids: { participantId: string; sessionId: string },
        logger: TrialLogger,
        callbacks: SessionCallbacks = {},
        adaptive = new AdaptiveDifficultyController(),
        rng: () => number = Math.random,
    ) {
        this.config = config;
        this.ids = ids;
        this.logger = logger;
        this.callbacks = callbacks;
        this.adaptive = adaptive;
        this.rng = rng;
    }

    start(): void {
        this.sessionElapsedMs = 0;
        this.startPhase(0);
    }

    update(deltaMs: number): void {
        if (this.finished || !this.runner) return;
        this.sessionElapsedMs += deltaMs;
        this.runner.update(deltaMs);

        while (this.runner.isPhaseFinished()) {
            this.endCurrentPhase();
            if (this.phaseIndex + 1 < PHASES.length) {
                this.startPhase(this.phaseIndex + 1);
                // 같은 프레임에 다음 구간으로 넘길 잔여 delta는 무시 (구간 경계는 프레임 정밀도면 충분)
                break;
            } else {
                this.finished = true;
                this.callbacks.onSessionEnd?.();
                return;
            }
        }
    }

    handleGesture(gesture: GestureEvent, rtOffsetMs = 0): void {
        this.runner?.handleGesture(gesture, rtOffsetMs);
    }

    /** 매 프레임 호출 — 이번 프레임에 포즈가 잡혔는지 (명세 18-5 tracking_fail_rate용) */
    reportPoseVisible(visible: boolean): void {
        this.runner?.reportPoseVisible(visible);
    }

    getCurrentPhase(): GamePhase | null {
        return this.phaseIndex >= 0 ? PHASES[this.phaseIndex] : null;
    }

    getCurrentLevel(): number {
        return this.getCurrentPhase() && TRAIN_PHASES.has(PHASES[this.phaseIndex]) ? this.currentLevel : 0;
    }

    getPhaseRemainingMs(): number {
        return this.runner ? Math.max(0, PHASE_DURATION_MS - this.runner.getElapsedMs()) : 0;
    }

    isSessionFinished(): boolean {
        return this.finished;
    }

    getHighestLevelReached(): number {
        return this.highestLevelReached;
    }

    getBlockDecisions(): BlockDecisionRecord[] {
        return [...this.decisions];
    }

    private startPhase(index: number): void {
        this.phaseIndex = index;
        const phase = PHASES[index];
        const isTrain = TRAIN_PHASES.has(phase);
        const level = isTrain ? this.currentLevel : 0;

        this.runner = new TrialRunner(
            this.buildProvider(phase, level),
            this.logger,
            {
                participantId: this.ids.participantId,
                sessionId: this.ids.sessionId,
                gameId: this.config.gameId,
                taskType: this.config.gameId,
                phase,
                level,
                phaseStartElapsedMs: index * PHASE_DURATION_MS,
            },
            {
                onStimulusShown: (s, i) => this.callbacks.onStimulusShown?.(s, i, phase),
                onTrialLogged: (row) => this.callbacks.onTrialLogged?.(row),
                getInputMode: this.callbacks.getInputMode,
            },
        );

        this.callbacks.onPhaseStart?.(phase, level);
        this.runner.start();
    }

    private endCurrentPhase(): void {
        const phase = PHASES[this.phaseIndex];
        const isTrain = TRAIN_PHASES.has(phase);
        const level = isTrain ? this.currentLevel : 0;
        const stats = this.logger.getPhaseStats(phase);

        let decision: LevelDecision | null = null;
        if (isTrain) {
            decision = this.adaptive.evaluateBlock(stats);
            const next = this.adaptive.applyDecision(this.currentLevel, decision);
            if (next !== this.currentLevel) {
                this.callbacks.onLevelChanged?.(this.currentLevel, next);
                this.currentLevel = next;
            }
            this.highestLevelReached = Math.max(this.highestLevelReached, this.currentLevel);
        }

        const record: BlockDecisionRecord = { phase, level, stats, decision };
        this.decisions.push(record);
        this.callbacks.onPhaseEnd?.(record);
    }

    private buildProvider(phase: GamePhase, level: number): IStimulusProvider {
        const levelConfig = this.config.levels[level];
        if (!levelConfig) {
            throw new Error(`[SessionRunner] ${this.config.gameId}: level ${level} config가 없습니다`);
        }
        if (!TRAIN_PHASES.has(phase)) {
            if (!levelConfig.fixedScript) {
                throw new Error(`[SessionRunner] ${this.config.gameId}: 측정 구간용 fixedScript가 level 0에 없습니다`);
            }
            return new FixedScriptProvider(levelConfig.fixedScript, levelConfig.pool.items);
        }
        return new RandomPoolProvider(levelConfig.pool, TRIALS_PER_PHASE, this.rng);
    }
}
