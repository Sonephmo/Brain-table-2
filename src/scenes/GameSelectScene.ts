import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import { musicService } from '../game/MusicService';
import { cameraService } from '../input/CameraService';
import { mediaPipeService } from '../input/MediaPipeService';
import { handLandmarkerService } from '../input/HandLandmarkerService';
import { gestureService } from '../input/GestureService';
import { HandCursor } from '../ui/HandCursor';
import { WalkingCat } from '../ui/WalkingCat';
import type { TaskType } from '../systems/trial/types';

// 씬1(IntroScene)의 고양이 좌표와 동일한 스폰 위치 — 걷는 고양이가 손 위치를 따라 이동하기 전
// 시작점으로 사용 (전환 시 튀어 보이지 않도록)
const CAT_X = 946;   // IntroScene.ts와 동일 (left 824 + 244/2)
const CAT_Y = 967;   // IntroScene.ts와 동일 (top 845 + 244/2)

const THUMB_Y = 488;  // top 238 + 500/2
const THUMB_SIZE = 500;
const THUMB_HALF = THUMB_SIZE / 2;
const THUMB_X: Record<TaskType, number> = {
    selective: 363,     // left 113 + 500/2
    inhibition: 960,    // left 710 + 500/2
    interference: 1557, // left 1307 + 500/2
};
const THUMB_KEY: Record<TaskType, string> = {
    selective: 'thumb_selective',
    inhibition: 'thumb_inhibition',
    interference: 'thumb_interference',
};
const GAME_ORDER: TaskType[] = ['selective', 'inhibition', 'interference'];

// ── 툴팁 오버레이 스펙 (assets/2 Main select/ToolTip_overlay.md) ────────────
// 프레임 866x744, 내부 요소는 모두 프레임 좌상단 기준 상대좌표
const RECT_OFFSET = { x: 10, y: 0, w: 856, h: 744, radius: 5 };
const STORY_LABEL_OFFSET = { x: 0, y: 100 };
const PLAY_LABEL_OFFSET = { x: 38, y: 372 };

interface TooltipTextSpec { x: number; y: number; w: number; size: number; lineSpacing: number; }
interface TooltipSpec {
    frameX: number; frameY: number; rectAlpha: number;
    title: string; titleOffset: { x: number; y: number; w: number };
    storyText: string; storyOffset: TooltipTextSpec;
    playText: string; playOffset: TooltipTextSpec;
    /** 본문(스토리/플레이 방식) 폰트 — Code.md 기준 게임마다 다르다 */
    bodyFont: string;
}

// 제목/"스토리"/"플레이 방식" 라벨은 세 게임 모두 NeoDunggeunmo 36px (Code.md 공통)
const LABEL_FONT = 'NeoDunggeunmo';
const LABEL_FONT_SIZE = 36;
const letterSpacingOf = (fontSizePx: number) => -0.011 * fontSizePx; // Code.md: letter-spacing: -0.011em

const TOOLTIP_SPEC: Record<TaskType, TooltipSpec> = {
    selective: {
        frameX: 670, frameY: 168, rectAlpha: 0.8,
        title: '오늘의 집사 후보', titleOffset: { x: 289, y: 26, w: 347 },
        bodyFont: 'NeoDunggeunmo',
        storyText: "인간들이 놀아달라고 장난감을 내미네요. 하지만 도도한 길냥이는 오직 '최애 장난감'에만 반응하는 법!",
        storyOffset: { x: 76, y: 177, w: 753, size: 32, lineSpacing: 10 }, // line-height 150% ≈ 48px
        playText: '기본 자세: 고양이처럼 두 손을 가볍게 들어 준비해 주세요.\n파란색 깃털 낚싯대가 나오면? ➔ 두 팔을 번쩍 들어 만세!\n다른 물건이 나오면? ➔ 무시하고 가만히 참아주세요.',
        playOffset: { x: 68, y: 466, w: 790, size: 24, lineSpacing: 19 }, // line-height 200% ≈ 48px
    },
    inhibition: {
        // 원본 Figma 좌표(frameX 1159)는 프레임 폭 866을 더하면 2025로 캔버스(1920) 밖으로
        // 넘어가 텍스트가 잘리므로, 우측이 화면에 딱 맞도록 1054로 보정(1054+866=1920)
        frameX: 1054, frameY: 238, rectAlpha: 0.85,
        title: '햇살 명당 찾기', titleOffset: { x: 285, y: 26, w: 295 },
        bodyFont: 'Noto Sans',
        storyText: '따뜻하게 식빵 구울 명당을 찾아 골목길을 나섰어요! 좋아하는 물건을 발견하면 신나게 밟고, 싫어하는 물건이 나타나면 꾹 참아야 해요!',
        storyOffset: { x: 66, y: 172, w: 784, size: 28, lineSpacing: 8 }, // line-height 150% ≈ 42px
        playText: '기본 자세: 고양이처럼 두 손을 가볍게 들어 준비해 주세요.\n하얀 종이 뭉치나 박스 (좋아하는 물건)가 나오면? ➔ 양손을 아래로 가볍게 내려 밟기!\n까만 물웅덩이 (싫어하는 물건)가 나오면? ➔ 밟지 말고 동작을 딱 멈춰주세요.',
        playOffset: { x: 66, y: 453, w: 704, size: 28, lineSpacing: 8 }, // line-height 150% ≈ 42px
    },
    interference: {
        frameX: 390, frameY: 187, rectAlpha: 0.83,
        title: '자급자족 길냥이', titleOffset: { x: 291, y: 26, w: 293 },
        bodyFont: 'Noto Sans',
        storyText: "골목길 쥐 떼가 나타났어요! 쥐들이 시선을 이리저리 돌리며 헷갈리게 하지만, 우리는 오직 '가운데 쥐'만 노립니다!",
        storyOffset: { x: 74, y: 183, w: 746, size: 32, lineSpacing: 10 }, // line-height 150% ≈ 48px
        playText: "주변 쥐들에게 속지 말고, 오직 '가운데 쥐'가 보는 방향으로 펀치를 날리세요! 기본 자세: 두 손을 주먹쥐고 가슴 앞에 들어 준비해 주세요.\n왼쪽을 보면? ➔ 왼손 번쩍 들기! 오른쪽을 보면? ➔ 오른손 번쩍 들기!\n위쪽을 보면? ➔ 양손을 위로 번쩍! 아래쪽을 보면? ➔ 양손을 아래로 내리기!",
        playOffset: { x: 74, y: 467, w: 759, size: 24, lineSpacing: 7 }, // line-height 150% ≈ 36px
    },
};

export default class GameSelectScene extends Phaser.Scene {
    private selected = false;
    private tooltips: Partial<Record<TaskType, Phaser.GameObjects.Container>> = {};
    private mouseHoverGame: TaskType | null = null;
    private handHoverGame: TaskType | null = null;
    private shownTooltip: TaskType | null = null;
    private handCursor!: HandCursor;
    private walkingCat!: WalkingCat;

    constructor() {
        super(SCENES.GAME_SELECT);
    }

    create(): void {
        this.selected = false;
        this.mouseHoverGame = null;
        this.handHoverGame = null;
        this.shownTooltip = null;
        this.tooltips = {};

        // 메인화면과 동일한 배경 — 씬1 기상 모션이 디졸브 없이 그대로 이어지도록
        const bg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'main_bg')
            .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        try {
            (bg as any).postFX?.addBlur(0, 2, 2, 1);
        } catch { /* noop */ }

        this.add.text(GAME_WIDTH / 2, 100, '오늘의 훈련을 골라보라냥', {
            fontSize: '52px', color: '#ffffff', fontStyle: 'bold',
            stroke: '#00000080', strokeThickness: 6,
        }).setOrigin(0.5);
        this.add.text(GAME_WIDTH / 2, 160, '3개를 모두 마치면 나의 집중냥 유형을 알 수 있어요', {
            fontSize: '24px', color: '#ffffff',
            stroke: '#00000080', strokeThickness: 4,
        }).setOrigin(0.5);

        // 인트로에서 이어지는 메인 테마 — 이미 재생 중이면 그대로 이어지고(끊김 없음),
        // 혹시 안 재생 중이면(직접 진입 등) 여기서라도 시작한다
        musicService.playMainTheme(this);

        GAME_ORDER.forEach((gameId, i) => this.buildThumb(gameId, i));

        // 손 위치를 따라 걷는 고양이 — 순수 장식용 연출(선택 로직과 무관)
        this.walkingCat = new WalkingCat(this, CAT_X, CAT_Y);
        this.events.once('shutdown', () => this.walkingCat.destroy());

        GAME_ORDER.forEach((gameId) => this.buildTooltip(gameId));

        // 키보드: 1/2/3 선택, ESC 인트로
        this.input.keyboard?.on('keydown-ONE', () => this.selectGame(GAME_ORDER[0]));
        this.input.keyboard?.on('keydown-TWO', () => this.selectGame(GAME_ORDER[1]));
        this.input.keyboard?.on('keydown-THREE', () => this.selectGame(GAME_ORDER[2]));
        // selectGame()이 이미 페이드아웃→CAMERA_CHECK 전환을 진행 중이면 ESC로 끼어들지 않는다
        // (안 그러면 같은 씬에서 scene.start()가 두 번 큐잉되어 전환이 꼬인다)
        this.input.keyboard?.on('keydown-ESC', () => { if (!this.selected) this.scene.start(SCENES.INTRO); });
        // 디졸브 없이 즉시 표시 (fadeIn 사용 안 함) — 씬1과 배경/고양이가 이어짐

        this.handCursor = new HandCursor(this);
        this.events.once('shutdown', () => this.handCursor.destroy());

        this.initCameraAsync();
    }

    update(_time: number, delta: number): void {
        this.walkingCat.update(delta);

        // 마우스 호버
        const p = this.input.activePointer;
        this.mouseHoverGame = this.gameAt(p.worldX, p.worldY);

        // 손(포즈) 호버 — 카메라/포즈 인식이 아직 없으면 null 유지
        const pose = gestureService.getLastPose();
        if (pose?.visible && pose.handCenter) {
            this.handHoverGame = this.gameAt(pose.handCenter.x * GAME_WIDTH, pose.handCenter.y * GAME_HEIGHT);
        } else {
            this.handHoverGame = null;
        }

        const target = this.mouseHoverGame ?? this.handHoverGame;
        if (target !== this.shownTooltip) {
            if (this.shownTooltip) this.tooltips[this.shownTooltip]?.setVisible(false);
            if (target) this.tooltips[target]?.setVisible(true);
            this.shownTooltip = target;
        }

        // 손 커서: 추적된 손이 선택 가능한 썸네일 위에 있으면 쥔 발 모양으로 표시하고,
        // 일정 시간 유지하면 마우스 클릭과 동일하게 해당 게임을 선택한다
        if (this.handCursor.update(delta, this.handHoverGame !== null) && this.handHoverGame) {
            this.selectGame(this.handHoverGame);
        }
    }

    private gameAt(x: number, y: number): TaskType | null {
        for (const gameId of GAME_ORDER) {
            const cx = THUMB_X[gameId];
            if (x >= cx - THUMB_HALF && x <= cx + THUMB_HALF && y >= THUMB_Y - THUMB_HALF && y <= THUMB_Y + THUMB_HALF) {
                return gameId;
            }
        }
        return null;
    }

    // ── 카메라/포즈 인식 미리 연결 (손 호버 감지를 위해 CameraCheckScene 이전에 시작) ──
    private async initCameraAsync(): Promise<void> {
        try {
            let video: HTMLVideoElement;
            if (cameraService.isReady()) {
                video = cameraService.videoElement!;
            } else {
                video = await cameraService.start();
            }
            if (!mediaPipeService.isRunning()) {
                await mediaPipeService.init(video);
            }
            if (!handLandmarkerService.isRunning()) {
                await handLandmarkerService.init(video);
            }
        } catch {
            // 카메라 없음 — 마우스/키보드로만 진행 (정상 동작)
        }
    }

    private buildThumb(gameId: TaskType, index: number): void {
        const cx = THUMB_X[gameId];
        const done = sessionStore.isGameCompleted(gameId);

        const thumb = this.add.image(cx, THUMB_Y, THUMB_KEY[gameId])
            .setDisplaySize(THUMB_SIZE, THUMB_SIZE)
            .setAlpha(done ? 0.55 : 1)
            .setInteractive({ useHandCursor: !done });

        this.add.text(cx, THUMB_Y + THUMB_SIZE / 2 + 40, `[${index + 1}] 키로도 선택 가능`, {
            fontSize: '20px', color: '#ffffff',
            stroke: '#00000080', strokeThickness: 3,
        }).setOrigin(0.5);

        if (done) {
            this.add.circle(cx + THUMB_SIZE / 2 - 36, THUMB_Y - THUMB_SIZE / 2 + 36, 34, 0x4ade80)
                .setStrokeStyle(4, 0xffffff);
            this.add.text(cx + THUMB_SIZE / 2 - 36, THUMB_Y - THUMB_SIZE / 2 + 36, '✓', {
                fontSize: '40px', color: '#ffffff', fontStyle: 'bold',
            }).setOrigin(0.5);
            return;
        }

        thumb.on('pointerover', () => this.tweens.add({ targets: thumb, scale: 1.05, duration: 120 }));
        thumb.on('pointerout',  () => this.tweens.add({ targets: thumb, scale: 1.0,  duration: 120 }));
        thumb.on('pointerdown', () => this.selectGame(gameId));
    }

    // ── 마우스/손 호버 시 표시되는 설명 툴팁 (assets/2 Main select/ToolTip_overlay.md) ──
    private buildTooltip(gameId: TaskType): void {
        const spec = TOOLTIP_SPEC[gameId];
        const container = this.add.container(spec.frameX, spec.frameY)
            .setDepth(LAYER_DEPTH.MODAL_UI)
            .setVisible(false);

        const panel = this.add.graphics();
        panel.fillStyle(0x000000, spec.rectAlpha);
        panel.fillRoundedRect(RECT_OFFSET.x, RECT_OFFSET.y, RECT_OFFSET.w, RECT_OFFSET.h, RECT_OFFSET.radius);
        container.add(panel);

        container.add(this.add.text(spec.titleOffset.x + spec.titleOffset.w / 2, spec.titleOffset.y, spec.title, {
            fontFamily: LABEL_FONT, fontSize: `${LABEL_FONT_SIZE}px`, color: '#ffffff', align: 'center',
            letterSpacing: letterSpacingOf(LABEL_FONT_SIZE),
        }).setOrigin(0.5, 0));

        container.add(this.add.text(STORY_LABEL_OFFSET.x, STORY_LABEL_OFFSET.y, '스토리', {
            fontFamily: LABEL_FONT, fontSize: `${LABEL_FONT_SIZE}px`, color: '#ffffff', align: 'center',
            letterSpacing: letterSpacingOf(LABEL_FONT_SIZE),
        }));
        container.add(this.add.text(spec.storyOffset.x, spec.storyOffset.y, spec.storyText, {
            fontFamily: spec.bodyFont, fontSize: `${spec.storyOffset.size}px`, color: '#ffffff',
            wordWrap: { width: spec.storyOffset.w }, lineSpacing: spec.storyOffset.lineSpacing,
            letterSpacing: letterSpacingOf(spec.storyOffset.size),
        }));

        container.add(this.add.text(PLAY_LABEL_OFFSET.x, PLAY_LABEL_OFFSET.y, '플레이 방식', {
            fontFamily: LABEL_FONT, fontSize: `${LABEL_FONT_SIZE}px`, color: '#ffffff', align: 'center',
            letterSpacing: letterSpacingOf(LABEL_FONT_SIZE),
        }));
        container.add(this.add.text(spec.playOffset.x, spec.playOffset.y, spec.playText, {
            fontFamily: spec.bodyFont, fontSize: `${spec.playOffset.size}px`, color: '#ffffff',
            wordWrap: { width: spec.playOffset.w }, lineSpacing: spec.playOffset.lineSpacing,
            letterSpacing: letterSpacingOf(spec.playOffset.size),
        }));

        this.tooltips[gameId] = container;
    }

    private selectGame(gameId: TaskType): void {
        if (this.selected) return;
        // 이미 완료한 게임은 재선택 대신 남은 게임 유도 (재플레이 시 데이터 덮어씀 방지)
        if (sessionStore.isGameCompleted(gameId)) return;
        this.selected = true;

        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            musicService.stopMainTheme(); // 카메라체크/튜토리얼 자체 음악(music_tutorial)으로 넘어감
            this.scene.start(SCENES.CAMERA_CHECK, { gameId });
        });
    }
}
