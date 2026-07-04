import type { GestureEvent, GestureThresholds, PlayerPose } from './types';

type ArmState = 'idle' | 'armed';

/**
 * 4가지 제스처(ARMS_UP/HANDS_DOWN/LEFT_RAISE/RIGHT_RAISE)를 우선순위 기반으로
 * 상호배타적으로 분류한다. Phaser/eventBus에 의존하지 않는 순수 클래스라
 * 카메라 없이 합성 pose로도 유닛테스트 가능하다.
 *
 * FistDetector/ArmShakeDetector(v1)의 edge-trigger+쿨다운+재무장 패턴을 일반화:
 * 한 프레임에 하나의 카테고리만 발화하고, 중립 위치로 복귀하기 전엔 재발화하지 않는다.
 */
export class GestureClassifier {
    private thresholds: GestureThresholds;
    private neutralWristY: number | null = null;
    private state: ArmState = 'idle';
    // -Infinity로 초기화: timestampMs가 작은 값(테스트 클럭, 혹은 페이지 로드 직후의 performance.now())일 때
    // "0에 너무 가깝다"는 이유로 최초 제스처가 쿨다운에 막히는 것을 방지한다.
    private lastFireTime = -Infinity;

    constructor(thresholds: GestureThresholds) {
        this.thresholds = thresholds;
    }

    /** CameraCheckScene에서 게임별 기본자세를 확인하는 순간의 pose로 호출 */
    calibrateNeutral(pose: PlayerPose): void {
        if (pose.leftWrist && pose.rightWrist) {
            this.neutralWristY = (pose.leftWrist.y + pose.rightWrist.y) / 2;
        }
    }

    /** 트라이얼의 반응 윈도우가 새로 열릴 때 재무장 강제 리셋 */
    reset(): void {
        this.state = 'idle';
    }

    /** 매 프레임 호출. 새 제스처가 발화한 프레임에서만 non-null 반환 */
    update(pose: PlayerPose, timestampMs: number): GestureEvent | null {
        if (!pose.visible || !pose.leftWrist || !pose.rightWrist || !pose.nose) {
            return null;
        }

        const { upMarginFromNose, midMarginFromShoulder, downMarginFromNeutral, resetMarginFromNeutral, cooldownMs } = this.thresholds;

        const armsUp =
            pose.leftWrist.y  < pose.nose.y - upMarginFromNose &&
            pose.rightWrist.y < pose.nose.y - upMarginFromNose;

        const handsDown =
            this.neutralWristY !== null &&
            pose.leftWrist.y  > this.neutralWristY + downMarginFromNeutral &&
            pose.rightWrist.y > this.neutralWristY + downMarginFromNeutral;

        const leftAboveShoulder  = !!pose.leftShoulder  && pose.leftWrist.y  < pose.leftShoulder.y  - midMarginFromShoulder;
        const rightAboveShoulder = !!pose.rightShoulder && pose.rightWrist.y < pose.rightShoulder.y - midMarginFromShoulder;

        const leftRaise  = leftAboveShoulder  && !rightAboveShoulder;
        const rightRaise = rightAboveShoulder && !leftAboveShoulder;

        // 우선순위: ARMS_UP > HANDS_DOWN > LEFT/RIGHT_RAISE — 겹치는 경우 안전한 쪽(더 명확한 신호)을 우선
        let matched: GestureEvent | null = null;
        if (armsUp) matched = 'ARMS_UP';
        else if (handsDown) matched = 'HANDS_DOWN';
        else if (leftRaise) matched = 'LEFT_RAISE';
        else if (rightRaise) matched = 'RIGHT_RAISE';

        const nearNeutral =
            this.neutralWristY !== null &&
            Math.abs(pose.leftWrist.y  - this.neutralWristY) <= resetMarginFromNeutral &&
            Math.abs(pose.rightWrist.y - this.neutralWristY) <= resetMarginFromNeutral;

        if (this.state === 'armed') {
            if (nearNeutral) this.state = 'idle';
            return null;
        }

        // state === 'idle'
        if (matched && (timestampMs - this.lastFireTime) >= cooldownMs) {
            this.state = 'armed';
            this.lastFireTime = timestampMs;
            return matched;
        }
        return null;
    }

    getArmState(): ArmState {
        return this.state;
    }
}
