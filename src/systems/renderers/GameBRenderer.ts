import { SimpleStimulusRenderer } from './SimpleStimulusRenderer';
import { LAYER_DEPTH } from '../../game/constants';

/**
 * 게임B(햇살 명당 탐험) 전용 레이아웃 — assets/Game B/Code.md (Figma "B Game play 1~5") 스펙.
 * 게임A와 달리 사람 캐릭터/손 오버레이가 없다 — 배경 위에 글로우(effect_02, 전 스테이지
 * 고정 위치) + 자극 아이템만 놓인다. 아이템 y좌표만 스테이지별로 조금씩 다르다
 * (play1=683, play2=643, play3/4=601 — Code.md 좌표를 중심좌표로 환산한 값).
 */
const GLOW_X = 960, GLOW_Y = 601, GLOW_SIZE = 900;
const ITEM_Y_BY_LEVEL = [683, 643, 601, 601]; // index = level (0~3)

export class GameBRenderer extends SimpleStimulusRenderer {
    create(): void {
        super.create();
        // 글로우는 전 스테이지 고정 위치라 레벨 변경에 반응할 필요가 없다 — 참조 보관 불필요
        if (this.scene.textures.exists('g2_effect_glow')) {
            this.keep(
                this.scene.add.image(GLOW_X, GLOW_Y, 'g2_effect_glow')
                    .setDisplaySize(GLOW_SIZE, GLOW_SIZE)
                    .setDepth(LAYER_DEPTH.BACKGROUND + 2),
            );
        }
    }

    protected getStimulusPos(): { x: number; y: number } {
        const y = ITEM_Y_BY_LEVEL[Math.min(Math.max(this.currentLevel, 0), ITEM_Y_BY_LEVEL.length - 1)];
        return { x: GLOW_X, y };
    }
}
