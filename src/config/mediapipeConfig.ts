// 하나의 파일로 모아둬서 CDN ↔ 로컬 vendoring 전환을 한 곳에서 할 수 있게 한다.
// 개발 초기: CDN 동적 import (빠른 프로토타이핑)
// 출시 전 하드닝: public/assets/mediapipe/ 에 wasm+model을 내려받아 동일 출처로 전환 권장 (오프라인 키오스크 안정성)
export const MP_VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs';
export const MP_WASM_URL   = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
export const MP_POSE_MODEL_URL =
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
