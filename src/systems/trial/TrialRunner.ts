import type { GestureEvent } from '../../input/gestures/types';
import type { BlockPosition, GamePhase, InputMode, StimulusDef, TaskType, TrialLogRow } from './types';
import { congruencyOf, targetStatusOf, PHASE_TO_BLOCK_ID } from './types';
import type { IStimulusProvider } from './providers';
import type { TrialLogger } from './TrialLogger';
import { STIMULUS_INTERVAL_MS, TRIALS_PER_PHASE } from '../../config/sessionConfig';
import { ResponseWindow } from './ResponseWindow';

export interface TrialMeta {
    participantId: string;
    sessionId: string;
    gameId: string;
    taskType: TaskType;
    phase: GamePhase;
    level: number;
    /** 세션 시작 기준으로 이 구간이 시작된 시각(ms) — onset 절대시간 기록용 */
    phaseStartElapsedMs: number;
}

export interface TrialRunnerCallbacks {
    /** 새 자극 제시 — 렌더러가 그리기 시작, GestureClassifier.reset() 호출 지점 */
    onStimulusShown?(stimulus: StimulusDef, trialIndex: number): void;
    onTrialLogged?(row: TrialLogRow): void;
    /** 이 시행이 어떤 판정 모드에서 수집됐는지 — 로그 행에 기록 (미지정 시 'gesture') */
    getInputMode?(): InputMode;
}

function blockPositionOf(trialIndex: number): BlockPosition {
    const third = TRIALS_PER_PHASE / 3;
    if (trialIndex < Math.floor(third)) return 'early';
    if (trialIndex < Math.floor(2 * third)) return 'middle';
    return 'late';
}

/**
 * 한 구간(40초, 20 trial)의 자극 제시→반응 수집→판정→로깅 루프.
 * Phaser에 의존하지 않는 순수 클래스 — 씬이 update(delta)와 handleGesture를 연결한다.
 * RT는 내부 경과시간 기준(프레임 단위 정밀도, MediaPipe 추론 주기 50ms보다 충분히 정밀).
 */
export class TrialRunner {
    private provider: IStimulusProvider;
    private logger: TrialLogger;
    private meta: TrialMeta;
    private callbacks: TrialRunnerCallbacks;

    private elapsedMs = 0;
    private trialIndex = -1;
    private window: ResponseWindow | null = null;
    private stimulus: StimulusDef | null = null;
    private finished = false;

    constructor(
        provider: IStimulusProvider,
        logger: TrialLogger,
        meta: TrialMeta,
        callbacks: TrialRunnerCallbacks = {},
    ) {
        this.provider = provider;
        this.logger = logger;
        this.meta = meta;
        this.callbacks = callbacks;
    }

    start(): void {
        this.elapsedMs = 0;
        this.presentTrial(0);
    }

    update(deltaMs: number): void {
        if (this.finished) return;
        this.elapsedMs += deltaMs;

        // 큰 delta(테스트/랙)에서도 트라이얼 경계를 놓치지 않도록 루프 처리
        while (!this.finished && this.elapsedMs >= (this.trialIndex + 1) * STIMULUS_INTERVAL_MS) {
            this.closeAndLogCurrent();
            const nextIndex = this.trialIndex + 1;
            if (nextIndex < TRIALS_PER_PHASE) {
                this.presentTrial(nextIndex);
            } else {
                this.finished = true;
            }
        }
    }

    /**
     * @param rtOffsetMs RT 치환 보정(ms) — 구역 판정 모드에서 한손 제스처의 모호성 해소
     *   대기시간처럼 "참가자 반응이 아닌 시스템 지연"을 RT에서 제외할 때 사용.
     *   기록되는 RT = (지금 경과시간 - 자극 onset) - rtOffsetMs (0 미만으로는 내려가지 않음)
     */
    handleGesture(gesture: GestureEvent, rtOffsetMs = 0): void {
        if (this.finished || !this.window) return;
        const onsetMs = this.trialIndex * STIMULUS_INTERVAL_MS;
        this.window.onGesture(gesture, Math.max(0, this.elapsedMs - onsetMs - rtOffsetMs));
    }

    /** 매 프레임 호출 — 이번 프레임에 포즈가 잡혔는지 (명세 18-5 tracking_fail_rate용) */
    reportPoseVisible(visible: boolean): void {
        if (this.finished || !this.window) return;
        this.window.onPoseSample(visible);
    }

    isPhaseFinished(): boolean {
        return this.finished;
    }

    getElapsedMs(): number {
        return this.elapsedMs;
    }

    getCurrentStimulus(): StimulusDef | null {
        return this.stimulus;
    }

    private presentTrial(index: number): void {
        this.trialIndex = index;
        this.stimulus = this.provider.next(index);
        this.window = new ResponseWindow(this.stimulus.expectedResponse);
        this.callbacks.onStimulusShown?.(this.stimulus, index);
    }

    private closeAndLogCurrent(): void {
        if (!this.window || !this.stimulus) return;
        const result = this.window.close();
        const s = this.stimulus;
        const onsetAbsMs = this.meta.phaseStartElapsedMs + this.trialIndex * STIMULUS_INTERVAL_MS;

        const row: TrialLogRow = {
            participantId: this.meta.participantId,
            sessionId: this.meta.sessionId,
            gameId: this.meta.gameId,
            taskType: this.meta.taskType,
            phase: this.meta.phase,
            blockId: PHASE_TO_BLOCK_ID[this.meta.phase],
            blockPosition: blockPositionOf(this.trialIndex),
            difficultyLevel: this.meta.level,
            trialIndex: this.trialIndex,
            stimulusId: s.id,
            targetStatus: targetStatusOf(s),
            congruency: congruencyOf(s),
            expectedResponse: s.expectedResponse,
            actualResponse: result.actualResponse,
            responseType: result.responseType,
            responseCount: result.responseCount,
            stimulusOnsetMs: onsetAbsMs,
            responseTimestampMs: result.reactionTimeMs !== null ? onsetAbsMs + result.reactionTimeMs : null,
            reactionTimeMs: result.reactionTimeMs,
            trackingLost: result.trackingLost,
            inputMode: this.callbacks.getInputMode?.() ?? 'gesture',
        };

        this.logger.logTrial(row);
        this.callbacks.onTrialLogged?.(row);
        this.window = null;
    }
}
