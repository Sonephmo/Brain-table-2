import { eventBus, Events } from '../game/eventBus';

export class CameraService {
    private stream: MediaStream | null = null;
    videoElement: HTMLVideoElement | null = null;
    // 로딩(getUserMedia 대기) 도중 여러 씬이 동시에 start()를 호출해도 스트림을
    // 두 번 열지 않도록, 진행 중인 요청을 그대로 공유한다.
    private pending: Promise<HTMLVideoElement> | null = null;

    async start(): Promise<HTMLVideoElement> {
        if (this.pending) return this.pending;
        this.pending = this.startInternal();
        try {
            return await this.pending;
        } finally {
            this.pending = null;
        }
    }

    private async startInternal(): Promise<HTMLVideoElement> {
        const video = document.createElement('video');
        video.width = 1280;
        video.height = 720;
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.style.display = 'none';
        document.body.appendChild(video);

        this.videoElement = video;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
                audio: false,
            });
            this.stream = stream;
            video.srcObject = stream;
            await video.play();
            eventBus.emit(Events.CAMERA_READY);
            return video;
        } catch (err) {
            eventBus.emit(Events.CAMERA_ERROR, err);
            throw err;
        }
    }

    stop(): void {
        if (this.stream) {
            this.stream.getTracks().forEach(t => t.stop());
            this.stream = null;
        }
        if (this.videoElement) {
            this.videoElement.remove();
            this.videoElement = null;
        }
    }

    async reconnect(): Promise<HTMLVideoElement> {
        this.stop();
        return this.start();
    }

    isReady(): boolean {
        return this.stream !== null && this.videoElement !== null;
    }
}

export const cameraService = new CameraService();
