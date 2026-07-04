import Phaser from 'phaser';
import { SCENES } from '../game/constants';
import { keyboardFallback } from '../input/KeyboardFallback';

export default class BootScene extends Phaser.Scene {
    constructor() {
        super(SCENES.BOOT);
    }

    create(): void {
        // 현장 운영 안정성: 웹캠/MediaPipe 인식이 불안정해도 앱 전체에서 항상 키보드로 진행 가능해야 한다.
        keyboardFallback.enable();

        this.scene.launch(SCENES.DEBUG_OVERLAY);
        this.scene.start(SCENES.PRELOAD);
    }
}
