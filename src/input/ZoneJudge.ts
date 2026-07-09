import type { GestureEvent, PlayerPose } from './gestures/types';
import {
    ZONE_UP_LEFT, ZONE_UP_RIGHT, ZONE_DOWN_LEFT, ZONE_DOWN_RIGHT,
    ZONE_SYNC_MS, ZONE_SINGLE_HAND_GRACE_MS, type ZoneSpec,
} from '../config/zoneJudgeConfig';

export interface ZoneFire {
    gesture: GestureEvent;
    /**
     * RT 치환 보정값(ms) — 발화 시각에서 이만큼 빼면 "구역에 처음 진입한 시각"이 된다.
     * 한손 제스처는 ARMS_UP과 위쪽 구역을 공유해서 반대손을 GRACE만큼 기다렸다 확정하는데,
     * 그 대기시간은 참가자의 반응속도가 아니므로 기록에서 제외한다:
     *   reaction_time_ms = (발화 시각 - 자극 onset) - rtOffsetMs
     */
    rtOffsetMs: number;
}

/** 정규화 좌표(0~1)의 점이 1920x1080 기준 타원 구역 안에 있는지 — CameraCheckScene.pointInEllipse와 동일식 */
function inZone(x: number, y: number, z: ZoneSpec): boolean {
    const px = x * 1920, py = y * 1080;
    const nx = (px - z.cx) / z.rx, ny = (py - z.cy) / z.ry;
    return nx * nx + ny * ny <= 1;
}

/**
 * 판정 모드 2(구역 판정) — 튜토리얼과 동일한 화면 고정 구역에 손 커서(손목)가 들어오면
 * 제스처를 확정한다. GestureClassifier(모드 1)와 달리 신체 기준선/캘리브레이션에 전혀
 * 의존하지 않는 절대 좌표 판정이라, 기준선 드리프트·양손 비동시성·재무장 잠김 문제가
 * 구조적으로 없다.
 *
 * 판정 규칙 (우선순위: ARMS_UP > HANDS_DOWN > LEFT/RIGHT_RAISE):
 * - ARMS_UP:    양 손목이 위쪽 두 구역에 각각 진입 (시차 ZONE_SYNC_MS 이내 허용)
 * - HANDS_DOWN: 양 손목이 아래쪽 두 구역에 각각 진입 (시차 동일 허용)
 * - LEFT_RAISE: 왼 손목만 위-왼쪽 구역에 진입. ARMS_UP도 활성인 게임(게임C)에서는
 *               반대손을 GRACE 시간만큼 기다려 ARMS_UP 여부를 확인한 뒤 확정하며,
 *               그 대기시간은 rtOffsetMs로 보정된다.
 * - RIGHT_RAISE: 좌우 대칭.
 *
 * 엣지 트리거: 시행 시작(reset) 후 손이 모든 구역 밖(중립)에 있는 걸 한 번 확인해야
 * 무장되고, 무장된 뒤의 "진입"만 발화로 인정한다 — 직전 시행의 자세가 남아있는 채로
 * 새 시행이 시작돼도 즉시 오발화하지 않는다.
 *
 * Phaser/eventBus 비의존 순수 클래스 — 합성 pose로 유닛테스트 가능.
 */
export class ZoneJudge {
    private active: Set<GestureEvent>;
    private armed = false;
    private lastLeftUpMs = -Infinity;
    private lastRightUpMs = -Infinity;
    private lastLeftDownMs = -Infinity;
    private lastRightDownMs = -Infinity;
    /** 한손 제스처 확정 대기 상태 (게임C에서 ARMS_UP과의 모호성 해소용) */
    private pendingSingle: { gesture: GestureEvent; sinceMs: number } | null = null;

    constructor(activeGestures: GestureEvent[]) {
        this.active = new Set(activeGestures);
    }

    /** 새 시행 시작 시 호출 — 무장 해제(중립 확인 필요) + 대기 상태 초기화 */
    reset(): void {
        this.armed = false;
        this.pendingSingle = null;
    }

    /** 매 프레임 호출. 제스처가 확정된 프레임에서만 non-null 반환 */
    update(pose: PlayerPose | null, nowMs: number): ZoneFire | null {
        if (!pose?.visible || !pose.leftWrist || !pose.rightWrist) return null;

        const L = pose.leftWrist, R = pose.rightWrist;
        const leftUp = inZone(L.x, L.y, ZONE_UP_LEFT);
        const rightUp = inZone(R.x, R.y, ZONE_UP_RIGHT);
        const leftDown = inZone(L.x, L.y, ZONE_DOWN_LEFT);
        const rightDown = inZone(R.x, R.y, ZONE_DOWN_RIGHT);

        if (leftUp) this.lastLeftUpMs = nowMs;
        if (rightUp) this.lastRightUpMs = nowMs;
        if (leftDown) this.lastLeftDownMs = nowMs;
        if (rightDown) this.lastRightDownMs = nowMs;

        // 활성 제스처와 관련된 구역에 손이 하나도 없으면 "중립" — 무장하고 대기 상태 해제
        const upRelevant = this.active.has('ARMS_UP') || this.active.has('LEFT_RAISE') || this.active.has('RIGHT_RAISE');
        const downRelevant = this.active.has('HANDS_DOWN');
        const anyInZone = (upRelevant && (leftUp || rightUp)) || (downRelevant && (leftDown || rightDown));
        if (!anyInZone) {
            this.armed = true;
            this.pendingSingle = null;
            return null;
        }
        if (!this.armed) return null; // 직전 시행의 자세가 남아있음 — 중립을 거쳐야 인정

        const armsUp = this.active.has('ARMS_UP') &&
            (nowMs - this.lastLeftUpMs) <= ZONE_SYNC_MS &&
            (nowMs - this.lastRightUpMs) <= ZONE_SYNC_MS;
        if (armsUp) return this.fire('ARMS_UP', 0);

        const handsDown = this.active.has('HANDS_DOWN') &&
            (nowMs - this.lastLeftDownMs) <= ZONE_SYNC_MS &&
            (nowMs - this.lastRightDownMs) <= ZONE_SYNC_MS;
        if (handsDown) return this.fire('HANDS_DOWN', 0);

        const single: GestureEvent | null =
            this.active.has('LEFT_RAISE') && leftUp && !rightUp ? 'LEFT_RAISE'
            : this.active.has('RIGHT_RAISE') && rightUp && !leftUp ? 'RIGHT_RAISE'
            : null;

        if (single === null) {
            this.pendingSingle = null;
            return null;
        }

        // ARMS_UP이 활성이 아니면(한손 제스처만 있는 게임 구성) 모호성이 없으므로 즉시 확정
        if (!this.active.has('ARMS_UP')) return this.fire(single, 0);

        // ARMS_UP과 모호 — 반대손이 올라올 수 있으니 GRACE만큼 기다렸다 확정
        if (this.pendingSingle?.gesture !== single) {
            this.pendingSingle = { gesture: single, sinceMs: nowMs };
            return null;
        }
        const waited = nowMs - this.pendingSingle.sinceMs;
        if (waited >= ZONE_SINGLE_HAND_GRACE_MS) {
            return this.fire(single, waited); // 대기시간은 RT에서 보정
        }
        return null;
    }

    private fire(gesture: GestureEvent, rtOffsetMs: number): ZoneFire {
        this.armed = false; // 다시 중립을 거쳐야 다음 발화 가능
        this.pendingSingle = null;
        return { gesture, rtOffsetMs };
    }

    /** 화면 오버레이용 — 현재 각 손목이 어느 구역 안에 있는지 */
    getZoneStates(pose: PlayerPose | null): { upLeft: boolean; upRight: boolean; downLeft: boolean; downRight: boolean } {
        if (!pose?.visible || !pose.leftWrist || !pose.rightWrist) {
            return { upLeft: false, upRight: false, downLeft: false, downRight: false };
        }
        return {
            upLeft: inZone(pose.leftWrist.x, pose.leftWrist.y, ZONE_UP_LEFT),
            upRight: inZone(pose.rightWrist.x, pose.rightWrist.y, ZONE_UP_RIGHT),
            downLeft: inZone(pose.leftWrist.x, pose.leftWrist.y, ZONE_DOWN_LEFT),
            downRight: inZone(pose.rightWrist.x, pose.rightWrist.y, ZONE_DOWN_RIGHT),
        };
    }
}
