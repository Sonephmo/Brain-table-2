import { HandLandmarker, FilesetResolver, type HandLandmarkerOptions } from '@mediapipe/tasks-vision';
import { MP_WASM_URL, MP_HAND_MODEL_URL } from '../config/mediapipeConfig';

/**
 * 손 커서의 클릭 상태(주먹/편 손) 판정 전용. PoseLandmarker(몸 전체)와 별도로
 * 손가락 단위 정밀도가 필요해서 HandLandmarker를 추가로 돌린다.
 * v2는 1인용이라 numHands=1 — 가장 먼저 잡힌 손 하나만 사용한다.
 */
export class HandLandmarkerService {
    private running = false;
    private stopped = false;
    private rafId = 0;
    private handLandmarker: HandLandmarker | null = null;
    private isFist = false;
    private lastInferenceTime = 0;
    private readonly inferenceIntervalMs = 50;
    // WASM/모델 로딩 도중(running이 아직 true가 되기 전) 여러 씬이 동시에 init()을
    // 호출해도 로딩을 두 번 하지 않도록, 진행 중인 요청을 그대로 공유한다.
    private pendingInit: Promise<void> | null = null;

    async init(video: HTMLVideoElement): Promise<void> {
        if (this.running) return;
        if (this.pendingInit) return this.pendingInit;
        this.pendingInit = this.initInternal(video);
        try {
            await this.pendingInit;
        } finally {
            this.pendingInit = null;
        }
    }

    private async initInternal(video: HTMLVideoElement): Promise<void> {
        this.stopped = false;
        try {
            const fileset = await FilesetResolver.forVisionTasks(MP_WASM_URL);
            if (this.stopped) return;

            const opts = (delegate: 'GPU' | 'CPU'): HandLandmarkerOptions => ({
                baseOptions: { modelAssetPath: MP_HAND_MODEL_URL, delegate },
                runningMode: 'VIDEO',
                numHands: 1,
                minHandDetectionConfidence: 0.5,
                minHandPresenceConfidence: 0.5,
                minTrackingConfidence: 0.5,
            });

            try {
                this.handLandmarker = await HandLandmarker.createFromOptions(fileset, opts('GPU'));
            } catch {
                console.warn('[HandLandmarkerService] GPU 실패, CPU 재시도...');
                this.handLandmarker = await HandLandmarker.createFromOptions(fileset, opts('CPU'));
            }

            if (this.stopped) return;
            this.startLoop(video);
            console.log('[HandLandmarkerService] 초기화 완료');
        } catch (err) {
            console.warn('[HandLandmarkerService] 로드 실패:', err);
        }
    }

    private startLoop(video: HTMLVideoElement): void {
        this.running = true;
        const loop = (ts: number) => {
            if (!this.running) return;
            if (ts - this.lastInferenceTime >= this.inferenceIntervalMs) {
                this.lastInferenceTime = ts;
                try { this.processFrame(video, ts); }
                catch (err) { console.warn('[HandLandmarkerService] frame error:', err); }
            }
            this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
    }

    private processFrame(video: HTMLVideoElement, timestamp: number): void {
        if (!this.handLandmarker || video.readyState < 2) return;
        const result = this.handLandmarker.detectForVideo(video, timestamp);
        const lms = result.landmarks?.[0];
        this.isFist = lms ? this.detectFist(lms) : false;
    }

    // 검지·중지·약지·소지 tip이 PIP보다 아래(화면상 y가 더 큼) → 손가락이 말려있음 → 주먹
    private detectFist(lms: { x: number; y: number }[]): boolean {
        const tips = [8, 12, 16, 20];
        const pips = [6, 10, 14, 18];
        let curled = 0;
        for (let i = 0; i < tips.length; i++) {
            if ((lms[tips[i]]?.y ?? 0) > (lms[pips[i]]?.y ?? 0)) curled++;
        }
        return curled >= 3;
    }

    /** 현재 프레임 기준 주먹 여부 — 커서 클릭 판정용 */
    getIsFist(): boolean { return this.isFist; }

    isRunning(): boolean { return this.running; }

    stop(): void {
        this.stopped = true;
        this.running = false;
        cancelAnimationFrame(this.rafId);
        this.isFist = false;
    }
}

export const handLandmarkerService = new HandLandmarkerService();
