// 로컬 vendoring — @mediapipe/tasks-vision을 npm 의존성으로 설치하고,
// WASM 런타임과 모델 파일을 public/assets/mediapipe/에 두어 오프라인(부스 와이파이 불안정)에서도
// 카메라 인식이 끊기지 않도록 한다. (이전엔 CDN 동적 import — 인터넷 필요, 최초 로딩 지연/실패 위험)
//
// WASM 파일은 node_modules/@mediapipe/tasks-vision/wasm/ 에서 그대로 복사한 것이라,
// 패키지를 업그레이드하면 아래 명령으로 다시 동기화해야 한다:
//   cp node_modules/@mediapipe/tasks-vision/wasm/*.js node_modules/@mediapipe/tasks-vision/wasm/*.wasm public/assets/mediapipe/wasm/
export const MP_WASM_URL = 'assets/mediapipe/wasm';

// Pose Landmarker 모델 — Lite/Full/Heavy 중 선택.
// 원래 Lite였으나, 실사용에서 좌/우 손들기 인식이 반복적으로 부정확하다는 피드백이 있어
// Full로 전환(2026-07-07). 랜드마크 정확도/안정성이 높아지는 대신 추론이 무거워지므로
// 저사양 키오스크에서 프레임 저하가 보이면 'lite'로 되돌릴 것.
const POSE_MODEL_VARIANT: 'lite' | 'full' = 'full';

export const MP_POSE_MODEL_URL = `assets/mediapipe/models/pose_landmarker_${POSE_MODEL_VARIANT}.task`;

// Hand Landmarker 모델 — 손 커서의 주먹/편 손 판정(클릭 상태)에 사용.
// 손가락 단위 정밀도가 필요해서 Pose와는 별도 모델을 함께 돌린다.
export const MP_HAND_MODEL_URL = 'assets/mediapipe/models/hand_landmarker.task';

// 참고용 — 로컬 파일이 깨졌을 때 CDN으로 임시 전환하고 싶으면 아래 값을 사용
export const MP_VISION_CDN_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs';
export const MP_WASM_CDN_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
export const MP_POSE_MODEL_CDN_URL = (variant: 'lite' | 'full' | 'heavy' = POSE_MODEL_VARIANT) =>
    `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${variant}/float16/1/pose_landmarker_${variant}.task`;
export const MP_HAND_MODEL_CDN_URL =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
