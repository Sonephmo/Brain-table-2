import type Phaser from 'phaser';

// sp_cat_*, sp_cat_slp_* 원본 스프라이트 크기 (244x244) 기준 그림자 비율 —
// IntroScene의 잠자는 고양이 그림자 스펙을 기준으로 삼는다.
const BASE_SPRITE_SIZE = 244;
const SHADOW_WIDTH_RATIO = 200 / BASE_SPRITE_SIZE;
const SHADOW_HEIGHT_RATIO = 36 / BASE_SPRITE_SIZE;
const SHADOW_OFFSET_X_RATIO = 2 / BASE_SPRITE_SIZE;
const SHADOW_OFFSET_Y_RATIO = 108 / BASE_SPRITE_SIZE;
const SHADOW_ALPHA = 0.25;

/**
 * 모든 고양이 레이어(인트로/게임선택/엔딩)에 동일한 비율의 바닥 그림자를 그린다.
 * 고양이 스프라이트가 setScale(n)으로 확대/축소되어 있으면 scale 인자로 함께 맞춰준다.
 * 반드시 고양이 스프라이트보다 먼저 add해서 뒤(아래)에 깔리도록 한다.
 */
export function addCatShadow(
    scene: Phaser.Scene,
    catX: number,
    catY: number,
    scale = 1,
): Phaser.GameObjects.Ellipse {
    return scene.add.ellipse(
        catX + SHADOW_OFFSET_X_RATIO * BASE_SPRITE_SIZE * scale,
        catY + SHADOW_OFFSET_Y_RATIO * BASE_SPRITE_SIZE * scale,
        SHADOW_WIDTH_RATIO * BASE_SPRITE_SIZE * scale,
        SHADOW_HEIGHT_RATIO * BASE_SPRITE_SIZE * scale,
        0x000000,
        SHADOW_ALPHA,
    );
}
