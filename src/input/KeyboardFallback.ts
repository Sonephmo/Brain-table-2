import { eventBus, Events } from '../game/eventBus';
import type { GestureEvent } from './gestures/types';

// 운영 안정성을 위한 예비 키보드 입력 — 웹캠/MediaPipe 인식이 불안정해도 진행 가능해야 한다.
const KEY_TO_GESTURE: Record<string, GestureEvent> = {
    Space:      'ARMS_UP',
    ArrowUp:    'ARMS_UP',
    ArrowDown:  'HANDS_DOWN',
    ArrowLeft:  'LEFT_RAISE',
    ArrowRight: 'RIGHT_RAISE',
};

export class KeyboardFallback {
    private enabled = false;

    private handleKeydown = (e: KeyboardEvent): void => {
        if (!this.enabled || e.repeat) return;
        const gesture = KEY_TO_GESTURE[e.code];
        if (!gesture) return;
        eventBus.emit(Events.GESTURE_FIRED, {
            gesture,
            timestamp: performance.now(),
            source: 'keyboard',
        });
    };

    enable(): void {
        if (this.enabled) return;
        this.enabled = true;
        window.addEventListener('keydown', this.handleKeydown);
    }

    disable(): void {
        this.enabled = false;
        window.removeEventListener('keydown', this.handleKeydown);
    }

    isEnabled(): boolean {
        return this.enabled;
    }
}

export const keyboardFallback = new KeyboardFallback();
