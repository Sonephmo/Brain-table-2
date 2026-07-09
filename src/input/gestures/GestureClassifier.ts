import type { GestureEvent, GestureThresholds, PlayerPose } from './types';

type ArmState = 'idle' | 'armed';

/**
 * 4가지 제스처(ARMS_UP/HANDS_DOWN/LEFT_RAISE/RIGHT_RAISE)를 우선순위 기반으로
 * 상호배타적으로 분류한다. Phaser/eventBus에 의존하지 않는 순수 클래스라
 * 카메라 없이 합성 pose로도 유닛테스트 가능하다.
 *
 * ── "쉬는 자세" 추적 기준선 (2026-07-07 재설계, v2) ─────────────────────────
 * 1세대: 캘리브레이션 순간의 절대 위치를 세션 내내 고정 기준으로 씀
 *   → 세션 중 자세가 흘러내리면 시행 시작과 동시에 HANDS_DOWN 오발화 → armed 잠김
 *     → 이후 정확한 손들기가 전부 무시됨.
 * 2세대: 자극 제시(reset()) 직후 첫 프레임의 손목 위치를 그 시행 하나의 기준선으로 캡처
 *   → 자세 흘러내림 문제는 해결됐지만, "같은 방향이 연속으로 나올 때"가 깨짐:
 *     직전 시행에서 든 손을 다음 시행 시작까지 안 내리고 있으면, 새 기준선이 "이미
 *     들려 있는 위치"로 캡처되어서 그 이상 더 들어야만 인식되는 모순이 생김.
 *
 * 지금(3세대)은 "쉬는 자세" 기준선을 세션 내내 하나 유지하되, 손이 어떤 제스처
 * 문턱도 넘지 않은(=쉬고 있다고 볼 수 있는) 프레임에서만 아주 천천히(REST_TRACK_ALPHA)
 * 현재 위치 쪽으로 따라가게 한다:
 * - 자세가 서서히 흘러내리는 건 결국 기준선도 같이 흘러내려서 흡수됨(1세대 문제 해결)
 * - 손을 든 채로 다음 시행을 맞아도 "들고 있는 동안"은 기준선이 안 움직이므로,
 *   같은 방향이 연속으로 나와도 여전히 같은(낮은) 기준선 대비로 판정됨(2세대 문제 해결)
 */
export class GestureClassifier {
    private thresholds: GestureThresholds;
    // "쉬는 자세" 기준선 — 캘리브레이션으로 초기화된 뒤 세션 내내 천천히 추적
    private restLeftY: number | null = null;
    private restRightY: number | null = null;
    private state: ArmState = 'idle';
    private armedGesture: GestureEvent | null = null; // armed 상태를 유발한 제스처 — 이것과 "다른" 제스처는 즉시 재발화 허용
    private pendingRearm = false;        // reset() 후 다음 프레임에서 재무장 여부 판단
    private clearMs = 0;                 // armed 중 "무입력 상태" 누적 시간
    private lastUpdateTs: number | null = null;
    // -Infinity로 초기화: timestampMs가 작은 값(테스트 클럭, 혹은 페이지 로드 직후의 performance.now())일 때
    // "0에 너무 가깝다"는 이유로 최초 제스처가 쿨다운에 막히는 것을 방지한다.
    private lastFireTime = -Infinity;
    private static readonly REARM_CLEAR_MS = 250;
    // 매 프레임 현재 위치 쪽으로 이만큼씩만(비율) 다가간다 — 수십 프레임에 걸쳐 서서히 적응
    private static readonly REST_TRACK_ALPHA = 0.03;

    // ARMS_UP/HANDS_DOWN(양손 제스처) 판정용 — 각 손목이 "마지막으로 개별 조건을 만족한 시각".
    // 사람은 양손을 완벽히 같은 프레임에 동시에 움직이지 못한다(한쪽이 항상 살짝 먼저/늦게 도착).
    // 두 손목이 정확히 같은 프레임에 동시에 만족해야 한다고 요구하면 이 시차만으로도 판정이
    // 계속 새므로, BIMANUAL_SYNC_MS 이내에 "각각" 조건을 만족한 적이 있으면 동시로 인정한다.
    private lastLeftUpMs = -Infinity;
    private lastRightUpMs = -Infinity;
    private lastLeftDownMs = -Infinity;
    private lastRightDownMs = -Infinity;
    private static readonly BIMANUAL_SYNC_MS = 350;

    constructor(thresholds: GestureThresholds) {
        this.thresholds = thresholds;
    }

    /** CameraCheckScene에서 게임별 기본자세를 확인하는 순간의 pose로 호출 — 쉬는 자세 기준선의 초기값 */
    calibrateNeutral(pose: PlayerPose): void {
        if (pose.leftWrist && pose.rightWrist) {
            this.restLeftY = pose.leftWrist.y;
            this.restRightY = pose.rightWrist.y;
        }
    }

    /**
     * 트라이얼의 반응 윈도우가 새로 열릴 때(자극 제시) 호출 — 재무장 요청. 기준선은 건드리지 않는다.
     * 곧바로 idle로 풀지 않고 다음 프레임에서 판단한다: 직전 시행의 제스처(든 손)를 아직
     * 유지하고 있으면 armed로 두어, 그 자세가 새 시행 시작 순간 즉시(RT≈0) 오발화하는 것을 막는다.
     */
    reset(): void {
        this.pendingRearm = true;
        this.clearMs = 0;
    }

    /** 매 프레임 호출. 새 제스처가 발화한 프레임에서만 non-null 반환 */
    update(pose: PlayerPose, timestampMs: number): GestureEvent | null {
        if (!pose.visible || !pose.leftWrist || !pose.rightWrist || !pose.nose) {
            this.lastUpdateTs = timestampMs;
            return null;
        }

        const dt = this.lastUpdateTs !== null ? Math.max(0, timestampMs - this.lastUpdateTs) : 0;
        this.lastUpdateTs = timestampMs;

        const { upMarginFromNose, raiseMarginFromNeutral, downMarginFromNeutral, cooldownMs } = this.thresholds;

        // 개별 손목이 "지금" 조건을 만족하는지 먼저 계산 — 만족한 시각을 기록해두고, 두 손목이
        // BIMANUAL_SYNC_MS 이내에 각자 만족했으면 "동시에 들었다/내렸다"로 인정한다.
        const leftUpNow  = pose.leftWrist.y  < pose.nose.y - upMarginFromNose;
        const rightUpNow = pose.rightWrist.y < pose.nose.y - upMarginFromNose;
        if (leftUpNow)  this.lastLeftUpMs  = timestampMs;
        if (rightUpNow) this.lastRightUpMs = timestampMs;
        const armsUp =
            (timestampMs - this.lastLeftUpMs)  <= GestureClassifier.BIMANUAL_SYNC_MS &&
            (timestampMs - this.lastRightUpMs) <= GestureClassifier.BIMANUAL_SYNC_MS;

        // 기준선(없으면 어깨로 폴백) 대비 상대 판정
        const leftRef  = this.restLeftY  ?? pose.leftShoulder?.y  ?? null;
        const rightRef = this.restRightY ?? pose.rightShoulder?.y ?? null;

        const leftDownNow  = leftRef  !== null && pose.leftWrist.y  > leftRef  + downMarginFromNeutral;
        const rightDownNow = rightRef !== null && pose.rightWrist.y > rightRef + downMarginFromNeutral;
        if (leftDownNow)  this.lastLeftDownMs  = timestampMs;
        if (rightDownNow) this.lastRightDownMs = timestampMs;
        const handsDown =
            (timestampMs - this.lastLeftDownMs)  <= GestureClassifier.BIMANUAL_SYNC_MS &&
            (timestampMs - this.lastRightDownMs) <= GestureClassifier.BIMANUAL_SYNC_MS;

        const leftRaised  = leftRef  !== null && pose.leftWrist.y  < leftRef  - raiseMarginFromNeutral;
        const rightRaised = rightRef !== null && pose.rightWrist.y < rightRef - raiseMarginFromNeutral;

        // 한쪽 손을 들 때 반대쪽 팔도 같이 조금 들리는 경우: 더 확실히 든 쪽을 채택
        let leftRaise = false, rightRaise = false;
        if (leftRaised && rightRaised) {
            const leftAmount = leftRef! - pose.leftWrist.y;
            const rightAmount = rightRef! - pose.rightWrist.y;
            if (leftAmount > rightAmount) leftRaise = true; else rightRaise = true;
        } else {
            leftRaise = leftRaised;
            rightRaise = rightRaised;
        }

        // 우선순위: ARMS_UP > HANDS_DOWN > LEFT/RIGHT_RAISE — 겹치는 경우 안전한 쪽(더 명확한 신호)을 우선
        let matched: GestureEvent | null = null;
        if (armsUp) matched = 'ARMS_UP';
        else if (handsDown) matched = 'HANDS_DOWN';
        else if (leftRaise) matched = 'LEFT_RAISE';
        else if (rightRaise) matched = 'RIGHT_RAISE';

        // 아무 제스처도 안 걸린("쉬고 있다"고 볼 수 있는) 프레임에서만 기준선을 천천히 갱신.
        // 단, 손이 기준선에서 이미 많이 벗어나 있으면(=문턱을 향해 이동 중일 가능성) 기준선이
        // 손을 쫓아가지 않도록 거의 멈춘 속도로만 따라간다 — 이걸 안 막으면 손을 드는 동안
        // 문턱(기준선-margin)도 같이 올라가서, 천천히 든 손은 영영 판정되지 않는다.
        if (matched === null) {
            const track = (rest: number | null, y: number): number => {
                if (rest === null) return y;
                const near = Math.abs(y - rest) < raiseMarginFromNeutral * 0.6;
                const a = near
                    ? GestureClassifier.REST_TRACK_ALPHA
                    : GestureClassifier.REST_TRACK_ALPHA * 0.1; // 자세가 완전히 바뀐 경우만 수십 초에 걸쳐 흡수
                return rest + (y - rest) * a;
            };
            this.restLeftY  = track(this.restLeftY,  pose.leftWrist.y);
            this.restRightY = track(this.restRightY, pose.rightWrist.y);
        }

        // reset() 직후 첫 프레임: 직전 시행의 제스처 자세를 아직 유지 중이면 armed로
        // (그 자세를 풀어야 재무장), 이미 대기 자세면 곧바로 idle.
        if (this.pendingRearm) {
            this.pendingRearm = false;
            this.state = matched !== null ? 'armed' : 'idle';
            this.armedGesture = matched;
            this.clearMs = 0;
            return null;
        }

        if (this.state === 'armed') {
            if (matched === null) {
                this.clearMs += dt;
                if (this.clearMs >= GestureClassifier.REARM_CLEAR_MS) {
                    this.state = 'idle';
                    this.armedGesture = null;
                    this.clearMs = 0;
                }
                return null;
            }
            if (matched !== this.armedGesture && (timestampMs - this.lastFireTime) >= cooldownMs) {
                // 이전과 "다른" 제스처로 전환됨 — 굳이 중립자세를 거치지 않아도 그 자체로
                // 명확한 새 의도이므로 즉시 발화한다(같은 제스처를 계속 들고 있는 경우만 계속 억제).
                this.armedGesture = matched;
                this.lastFireTime = timestampMs;
                this.clearMs = 0;
                return matched;
            }
            this.clearMs = 0;
            return null;
        }

        // state === 'idle'
        if (matched && (timestampMs - this.lastFireTime) >= cooldownMs) {
            this.state = 'armed';
            this.armedGesture = matched;
            this.lastFireTime = timestampMs;
            return matched;
        }
        return null;
    }

    getArmState(): ArmState {
        return this.state;
    }

    /**
     * 특정 제스처의 판정 기준선을 정규화 y좌표(0~1)로 반환 — 튜토리얼에서 가르친
     * "이 선 위/아래로" 기준을 실제 게임 화면에도 시각적으로 표시하기 위함.
     * update()의 판정과 반드시 같은 기준(쉬는 자세 기준선→어깨)을 써야 한다.
     */
    getThresholdY(gesture: GestureEvent, pose: PlayerPose): number | null {
        const { upMarginFromNose, raiseMarginFromNeutral, downMarginFromNeutral } = this.thresholds;
        const leftRef  = this.restLeftY  ?? pose.leftShoulder?.y  ?? null;
        const rightRef = this.restRightY ?? pose.rightShoulder?.y ?? null;

        switch (gesture) {
            case 'ARMS_UP': {
                return pose.nose ? pose.nose.y - upMarginFromNose : null;
            }
            case 'HANDS_DOWN': {
                if (leftRef === null || rightRef === null) return null;
                return (leftRef + rightRef) / 2 + downMarginFromNeutral;
            }
            case 'LEFT_RAISE': {
                return leftRef !== null ? leftRef - raiseMarginFromNeutral : null;
            }
            case 'RIGHT_RAISE': {
                return rightRef !== null ? rightRef - raiseMarginFromNeutral : null;
            }
        }
    }
}
