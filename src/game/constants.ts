export const GAME_WIDTH = 1920;
export const GAME_HEIGHT = 1080;

export const SCENES = {
    BOOT: 'BootScene',
    PRELOAD: 'PreloadScene',
    LOGIN: 'LoginScene',
    INTRO: 'IntroScene',
    GAME_SELECT: 'GameSelectScene',
    CAMERA_CHECK: 'CameraCheckScene',
    COGNITIVE_GAME: 'CognitiveGameScene',
    RESULT: 'ResultScene',
    SESSION_ENDING: 'SessionEndingScene',
    TRANSITION: 'TransitionScene',
    DEBUG_OVERLAY: 'DebugOverlayScene',
} as const;

export const LAYER_DEPTH = {
    BACKGROUND: 0,
    DEBUG_CAMERA: 10,
    GAME_OBJECT: 30,
    FEEDBACK_EFFECT: 40,
    GAMEPLAY_UI: 50,
    ENDING: 60,
    MODAL_UI: 70,
    TRANSITION: 80,
    HAND_CURSOR: 100,
} as const;
