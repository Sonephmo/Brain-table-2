import Phaser from 'phaser';
import { SCENES } from '../game/constants';
import { keyboardFallback } from '../input/KeyboardFallback';
import { gestureService } from '../input/GestureService';

export default class BootScene extends Phaser.Scene {
    constructor() {
        super(SCENES.BOOT);
    }

    create(): void {
        // 현장 운영 안정성: 웹캠/MediaPipe 인식이 불안정해도 앱 전체에서 항상 키보드로 진행 가능해야 한다.
        keyboardFallback.enable();
        // 포즈→제스처 분류는 앱 전역에서 단일 서비스가 담당 (중복 발화 방지)
        gestureService.start();

        this.scene.launch(SCENES.DEBUG_OVERLAY);
        this.scene.start(SCENES.PRELOAD);
    }
}
