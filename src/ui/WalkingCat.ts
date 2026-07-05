import Phaser from 'phaser';
import { GAME_WIDTH } from '../game/constants';
import { gestureService } from '../input/GestureService';
import { addCatShadow } from './CatShadow';

const WALK_SPEED = 220;        // px/sec
const ARRIVE_THRESHOLD = 40;   // 이 거리 이하로 좁혀지면 도착으로 간주
const LEAVE_THRESHOLD = 70;    // 도착/정지 상태에서 이 거리 이상 벌어져야 다시 걷기 시작 (히스테리시스로 경계 떨림 방지)
const IDLE_HOLD_MS = 600;      // Idle 유지 시간 — 이후 Look up으로 전환
const EDGE_MARGIN = 150;       // 화면 좌우 끝에서 이만큼 안쪽까지만 이동

// 그림자 오프셋 — src/ui/CatShadow.ts와 동일 비율(scale=1일 때 +2, +108)
const SHADOW_OFFSET_X = 2;

type CatState = 'WALK' | 'IDLE' | 'LOOK_UP';

/**
 * 게임 선택 화면 전용 — 웹캠으로 추적한 손의 X좌표를 따라 걷는 고양이.
 * 걷는 동안은 cat_walk_cycle(1~5 왕복) 애니메이션, 목표 지점에 도착하면
 * 잠시 Idle 포즈를 취한 뒤 Look up 포즈로 전환한다. 순수 장식용 연출이며
 * 게임 선택(툴팁/클릭) 로직과는 독립적으로 동작한다.
 */
export class WalkingCat {
    private sprite: Phaser.GameObjects.Sprite;
    private shadow: Phaser.GameObjects.Ellipse;
    private state: CatState = 'IDLE';
    private idleTimer = 0;
    private minX: number;
    private maxX: number;

    constructor(scene: Phaser.Scene, startX: number, groundY: number) {
        this.minX = EDGE_MARGIN;
        this.maxX = GAME_WIDTH - EDGE_MARGIN;
        this.shadow = addCatShadow(scene, startX, groundY, 1);
        this.sprite = scene.add.sprite(startX, groundY, 'cat_pose_idle');
    }

    update(deltaMs: number): void {
        const pose = gestureService.getLastPose();
        const target = pose?.visible && pose.handCenter
            ? Phaser.Math.Clamp(pose.handCenter.x * GAME_WIDTH, this.minX, this.maxX)
            : null;

        const dx = target === null ? 0 : target - this.sprite.x;
        const dist = Math.abs(dx);

        if (this.state === 'WALK') {
            if (target === null || dist <= ARRIVE_THRESHOLD) {
                this.enterIdle();
            } else {
                this.stepToward(target, dx, deltaMs);
            }
        } else {
            if (target !== null && dist > LEAVE_THRESHOLD) {
                this.state = 'WALK';
                this.sprite.play('cat_walk_cycle');
                this.stepToward(target, dx, deltaMs);
            } else if (this.state === 'IDLE') {
                this.idleTimer += deltaMs;
                if (this.idleTimer >= IDLE_HOLD_MS) {
                    this.state = 'LOOK_UP';
                    this.sprite.setTexture('cat_pose_lookup');
                }
            }
        }

        this.shadow.setPosition(this.sprite.x + SHADOW_OFFSET_X, this.shadow.y);
    }

    private stepToward(target: number, dx: number, deltaMs: number): void {
        const dir = Math.sign(dx);
        const step = WALK_SPEED * (deltaMs / 1000);
        const newX = Math.abs(dx) <= step ? target : this.sprite.x + dir * step;
        this.sprite.setX(newX);

        // 스프라이트가 원래 왼쪽을 보고 있으므로, 오른쪽으로 이동할 때만 좌우 반전
        if (dir !== 0) this.sprite.setFlipX(dir > 0);
    }

    private enterIdle(): void {
        this.state = 'IDLE';
        this.idleTimer = 0;
        this.sprite.anims.stop();
        this.sprite.setTexture('cat_pose_idle');
    }

    destroy(): void {
        this.sprite.destroy();
        this.shadow.destroy();
    }
}
