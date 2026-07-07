import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../game/constants';

const DEPTH     = 200;
const SPIN_RATE = 360 / 1000; // 1회전/초 (deg/ms)

/** 카메라/MediaPipe 초기화 등 잠깐의 대기 동안 보여주는 로딩 오버레이 (v1 이식) */
export class LoadingOverlay {
    private scene: Phaser.Scene;
    private objs: Phaser.GameObjects.GameObject[] = [];
    private circle!: Phaser.GameObjects.Image;
    private alive = true;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        this.build();
    }

    private add<T extends Phaser.GameObjects.GameObject>(obj: T): T {
        this.objs.push(obj);
        return obj;
    }

    private build(): void {
        const cx = GAME_WIDTH / 2;

        this.add(this.scene.add.rectangle(cx, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x111122)
            .setDepth(DEPTH));

        if (this.scene.textures.exists('loading_text')) {
            this.add(this.scene.add.image(cx, 460, 'loading_text')
                .setDisplaySize(500, 76).setDepth(DEPTH + 1));
        } else {
            this.add(this.scene.add.text(cx, 460, 'LOADING', {
                fontSize: '52px', color: '#ffffff', fontStyle: 'bold',
            }).setOrigin(0.5).setDepth(DEPTH + 1));
        }

        if (this.scene.textures.exists('loading_circle')) {
            this.circle = this.add(this.scene.add.image(cx, 600, 'loading_circle')
                .setDisplaySize(90, 90).setDepth(DEPTH + 1));
        }
    }

    update(delta: number): void {
        if (!this.alive) return;
        if (this.circle?.active) this.circle.angle += SPIN_RATE * delta;
    }

    /** 페이드 아웃 후 제거 */
    hide(onDone?: () => void): void {
        if (!this.alive) { onDone?.(); return; }
        this.scene.tweens.add({
            targets: this.objs, alpha: 0, duration: 500, ease: 'Sine.easeIn',
            onComplete: () => { this.destroy(); onDone?.(); },
        });
    }

    destroy(): void {
        this.alive = false;
        for (const o of this.objs) (o as { destroy?: () => void }).destroy?.();
        this.objs = [];
    }
}
