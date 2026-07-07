import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from './game/constants';
import BootScene from './scenes/BootScene';
import PreloadScene from './scenes/PreloadScene';
import IntroScene from './scenes/IntroScene';
import GameSelectScene from './scenes/GameSelectScene';
import CameraCheckScene from './scenes/CameraCheckScene';
import CognitiveGameScene from './scenes/CognitiveGameScene';
import ResultScene from './scenes/ResultScene';
import EndingScene from './scenes/EndingScene';
import GameCEndingScene from './scenes/GameCEndingScene';
import TransitionScene from './scenes/TransitionScene';
import DebugOverlayScene from './scenes/DebugOverlayScene';

window.addEventListener('load', () => {
    new Phaser.Game({
        width: GAME_WIDTH,
        height: GAME_HEIGHT,
        backgroundColor: '#1a1a2e',
        parent: 'game-container',
        audio: {
            disableWebAudio: false,
        },
        scale: {
            mode: Phaser.Scale.ScaleModes.FIT,
            autoCenter: Phaser.Scale.Center.CENTER_BOTH,
        },
        scene: [
            BootScene,
            PreloadScene,
            IntroScene,
            GameSelectScene,
            CameraCheckScene,
            CognitiveGameScene,
            ResultScene,
            EndingScene,
            GameCEndingScene,
            TransitionScene,
            DebugOverlayScene,
        ],
    });
});
