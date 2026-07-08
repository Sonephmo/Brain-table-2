import { PoseLandmarker, FilesetResolver, type PoseLandmarkerOptions } from '@mediapipe/tasks-vision';
import { eventBus, Events } from '../game/eventBus';
import { PlayerMapper } from './PlayerMapper';
import { MP_WASM_URL, MP_POSE_MODEL_URL } from '../config/mediapipeConfig';

const NUM_POSES = 1; // v2는 1인용 — v1의 2인 분할 로직 없음

export class MediaPipeService {
    private running = false;
    private rafId = 0;
    private poseLandmarker: PoseLandmarker | null = null;
    private lastRawLandmarks: any[][] = [];
    private playerMapper = new PlayerMapper();

    private lastInferenceTime = 0;
    private readonly inferenceIntervalMs = 50; // 추론 20fps 제한, 렌더링은 60fps 유지
    // WASM/모델 로딩 도중(running이 아직 true가 되기 전) 여러 씬이 동시에 init()을
    // 호출해도 로딩을 두 번 하지 않도록, 진행 중인 요청을 그대로 공유한다.
    private pendingInit: Promise<void> | null = null;

    async init(videoElement: HTMLVideoElement): Promise<void> {
        if (this.running) return;
        if (this.pendingInit) return this.pendingInit;
        this.pendingInit = this.initInternal(videoElement);
        try {
            await this.pendingInit;
        } finally {
            this.pendingInit = null;
        }
    }

    private async initInternal(videoElement: HTMLVideoElement): Promise<void> {
        try {
            // 로컬 vendoring: WASM/모델 모두 public/assets/mediapipe/에서 로드 (오프라인 동작 가능)
            const filesetResolver = await FilesetResolver.forVisionTasks(MP_WASM_URL);

            const opts = (delegate: 'GPU' | 'CPU'): PoseLandmarkerOptions => ({
                baseOptions: { modelAssetPath: MP_POSE_MODEL_URL, delegate },
                runningMode: 'VIDEO',
                numPoses: NUM_POSES,
                minPoseDetectionConfidence: 0.5,
                minPosePresenceConfidence:  0.5,
                minTrackingConfidence:      0.5,
            });

            try {
                this.poseLandmarker = await PoseLandmarker.createFromOptions(filesetResolver, opts('GPU'));
            } catch {
                console.warn('[MediaPipeService] GPU 초기화 실패, CPU로 재시도...');
                this.poseLandmarker = await PoseLandmarker.createFromOptions(filesetResolver, opts('CPU'));
            }

            this.start(videoElement);
            console.log('[MediaPipeService] 초기화 완료');
        } catch (err) {
            console.error('[MediaPipeService] 초기화 실패:', err);
        }
    }

    private start(videoElement: HTMLVideoElement): void {
        this.running = true;
        const loop = (timestamp: number) => {
            if (!this.running) return;
            if (timestamp - this.lastInferenceTime >= this.inferenceIntervalMs) {
                this.lastInferenceTime = timestamp;
                try {
                    this.processFrame(videoElement, timestamp);
                } catch (err) {
                    console.warn('[MediaPipeService] 프레임 처리 오류:', err);
                }
            }
            this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
    }

    private processFrame(video: HTMLVideoElement, timestamp: number): void {
        if (!this.poseLandmarker || video.readyState < 2) return;

        const result = this.poseLandmarker.detectForVideo(video, timestamp);
        this.lastRawLandmarks = result.landmarks ?? [];
        const pose = this.playerMapper.map(this.lastRawLandmarks);

        eventBus.emit(Events.VISION_POSE, pose);
    }

    isRunning(): boolean { return this.running; }

    getRawLandmarks(): any[][] { return this.lastRawLandmarks; }

    stop(): void {
        this.running = false;
        cancelAnimationFrame(this.rafId);
    }

    getPose() {
        return this.playerMapper.getState();
    }
}

export const mediaPipeService = new MediaPipeService();
