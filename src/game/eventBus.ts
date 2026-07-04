import Phaser from 'phaser';

export const eventBus = new Phaser.Events.EventEmitter();

export const Events = {
    CAMERA_READY: 'camera:ready',
    CAMERA_ERROR: 'camera:error',
    VISION_POSE: 'vision:pose',
    GESTURE_FIRED: 'gesture:fired',
    STIMULUS_SHOWN: 'stimulus:shown',
    TRIAL_LOGGED: 'trial:logged',
    PHASE_START: 'phase:start',
    PHASE_END: 'phase:end',
    LEVEL_CHANGED: 'level:changed',
    SESSION_END: 'session:end',
} as const;
