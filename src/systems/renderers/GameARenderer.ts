import Phaser from 'phaser';
import { SimpleStimulusRenderer } from './SimpleStimulusRenderer';
import { LAYER_DEPTH } from '../../game/constants';

/**
 * 게임A(장난치기) 전용 레이아웃 — assets/Game A/Code.md (Figma "A Game play 1~5") 스펙.
 * 배경 교체는 부모(SimpleStimulusRenderer.setLevel)가 config의 visual.background로 처리하고,
 * 여기서는 그 위에 얹히는 레이어를 추가한다:
 *
 *   배경(A_BG_0X) < 사람(A_Human_BG0X) < 손 오버레이(A_Hand_BG02) < 글로우(effect_02) < 자극 아이템
 *
 * 좌표는 Code.md의 left/top/width/height를 중심좌표로 환산한 값.
 * 사전/사후(level 0)는 "A Game play 1"의 좌표를 공유한다(play 5도 같은 배경/구성).
 */
interface StageLayout {
    human: string;               // 사람 캐릭터 텍스처 키
    humanX: number; humanY: number;      // 800x800
    handX: number; handY: number;        // 1350x759
    fxX: number; fxY: number;            // 900x900
    itemX: number; itemY: number;        // 500x500 (config.stimulusSize)
}

// index = level (0~3)
const LAYOUTS: StageLayout[] = [
    { human: 'g1_human_01', humanX: 960,  humanY: 659, handX: 1020, handY: 798, fxX: 1020, fxY: 727, itemX: 1020, itemY: 727 },
    { human: 'g1_human_02', humanX: 1015, humanY: 619, handX: 1015, handY: 780, fxX: 1015, fxY: 709, itemX: 1015, itemY: 700 },
    { human: 'g1_human_03', humanX: 956,  humanY: 629, handX: 956,  handY: 778, fxX: 956,  fxY: 707, itemX: 960,  itemY: 738 },
    { human: 'g1_human_04', humanX: 960,  humanY: 600, handX: 960,  handY: 778, fxX: 960,  fxY: 707, itemX: 960,  itemY: 750 },
];

const HUMAN_SIZE = 800;
const HAND_W = 1350, HAND_H = 759;
const FX_SIZE = 900;

export class GameARenderer extends SimpleStimulusRenderer {
    private human?: Phaser.GameObjects.Image;
    private handOverlay?: Phaser.GameObjects.Image;
    private glow?: Phaser.GameObjects.Image;

    create(): void {
        super.create(); // 배경/판정선 생성 + setLevel(0) — 이 시점엔 레이어가 아직 없어 applyLayout은 스킵됨

        // 텍스처가 있을 때만 레이어 생성 — 없으면 부모의 placeholder 배경만으로 동작
        const D = LAYER_DEPTH.BACKGROUND;
        if (this.scene.textures.exists(LAYOUTS[0].human)) {
            this.human = this.keep(this.scene.add.image(0, 0, LAYOUTS[0].human)
                .setDisplaySize(HUMAN_SIZE, HUMAN_SIZE).setDepth(D + 2));
        }
        if (this.scene.textures.exists('g1_hand_overlay')) {
            this.handOverlay = this.keep(this.scene.add.image(0, 0, 'g1_hand_overlay')
                .setDisplaySize(HAND_W, HAND_H).setDepth(D + 3));
        }
        if (this.scene.textures.exists('g1_effect_glow')) {
            this.glow = this.keep(this.scene.add.image(0, 0, 'g1_effect_glow')
                .setDisplaySize(FX_SIZE, FX_SIZE).setDepth(D + 4));
        }
        this.applyLayout(this.currentLevel);
    }

    setLevel(level: number): void {
        super.setLevel(level); // 배경 텍스처 교체 (config visual.background)
        this.applyLayout(level);
    }

    protected getStimulusPos(): { x: number; y: number } {
        const l = this.layoutOf(this.currentLevel);
        return { x: l.itemX, y: l.itemY };
    }

    private layoutOf(level: number): StageLayout {
        return LAYOUTS[Math.min(Math.max(level, 0), LAYOUTS.length - 1)];
    }

    private applyLayout(level: number): void {
        const l = this.layoutOf(level);
        if (this.human && this.scene.textures.exists(l.human)) {
            this.human.setTexture(l.human).setDisplaySize(HUMAN_SIZE, HUMAN_SIZE).setPosition(l.humanX, l.humanY);
        }
        this.handOverlay?.setPosition(l.handX, l.handY);
        this.glow?.setPosition(l.fxX, l.fxY);
    }
}
