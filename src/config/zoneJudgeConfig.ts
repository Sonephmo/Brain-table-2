import type { GestureEvent } from '../input/gestures/types';
import type { TaskType } from '../systems/trial/types';

/**
 * 판정 모드 2(구역 판정)의 구역 정의 — 튜토리얼(CameraCheckScene)이 화면에 그리는
 * 고양이 손 위치/원 가이드와 동일한 좌표를 사용한다 (Figma Code.md 기준, 1920x1080).
 * "튜토리얼에서 배운 그 위치에 손을 가져가면 판정된다"가 이 모드의 핵심이므로
 * 두 화면의 좌표가 반드시 일치해야 한다.
 */
export interface ZoneSpec {
    /** 중심/반지름 — 1920x1080 캔버스 픽셀 좌표 (화면 표시용) */
    cx: number;
    cy: number;
    rx: number;
    ry: number;
}

// 튜토리얼 좌표 그대로: 손 x=431/1488, 위=236, 아래=989, 원 크기 rx175/ry193
export const ZONE_UP_LEFT: ZoneSpec = { cx: 431, cy: 236, rx: 175, ry: 193 };
export const ZONE_UP_RIGHT: ZoneSpec = { cx: 1488, cy: 236, rx: 175, ry: 193 };
export const ZONE_DOWN_LEFT: ZoneSpec = { cx: 431, cy: 989, rx: 175, ry: 193 };
export const ZONE_DOWN_RIGHT: ZoneSpec = { cx: 1488, cy: 989, rx: 175, ry: 193 };

/** 게임별로 구역 판정이 인식하는 제스처 집합 — 이 집합의 구역만 화면에 그려지고 판정된다 */
export const ZONE_GESTURES_BY_GAME: Record<TaskType, GestureEvent[]> = {
    selective: ['ARMS_UP'],
    inhibition: ['HANDS_DOWN'],
    interference: ['ARMS_UP', 'HANDS_DOWN', 'LEFT_RAISE', 'RIGHT_RAISE'],
};

/** 양손 제스처(ARMS_UP/HANDS_DOWN)에서 두 손의 구역 진입 시차 허용치 — GestureClassifier와 동일 */
export const ZONE_SYNC_MS = 350;

/**
 * 한손 제스처(LEFT/RIGHT_RAISE) 확정 대기 — 위쪽 구역은 ARMS_UP과 공유되므로,
 * 한 손이 먼저 들어왔을 때 이 시간만큼 반대손을 기다려본 뒤 안 오면 한손 제스처로 확정한다.
 * (이 대기시간은 RT에서 보정되어 기록에는 포함되지 않는다 — ZoneJudge.rtOffsetMs)
 */
export const ZONE_SINGLE_HAND_GRACE_MS = 300;
