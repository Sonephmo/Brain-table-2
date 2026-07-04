import Phaser from 'phaser';
import { SCENES } from '../game/constants';

// TODO(Phase 8): 화이트아웃/페이드 트랜지션 연출 (필요 시 씬 전환에 끼워넣기)
export default class TransitionScene extends Phaser.Scene {
    constructor() {
        super(SCENES.TRANSITION);
    }
}
