import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { gameRegistry } from '../config/gameRegistry';
import { cameraService } from '../input/CameraService';
import { mediaPipeService } from '../input/MediaPipeService';
import { gestureService } from '../input/GestureService';
import { eventBus, Events } from '../game/eventBus';
import { LoadingOverlay } from '../ui/LoadingOverlay';
import type { SimpleStimulusDef, TaskType } from '../systems/trial/types';
import type { GestureEvent, GestureFiredPayload } from '../input/gestures/types';

// ── 3개 게임 공용 인터랙티브 그림 튜토리얼 ───────────────────────────────────
// assets/Game C/tut/Code.md(Figma A_1/B_1/C_1 game tut 시리즈)를 그대로 따른다.
// 카메라 체크 화면을 완전히 대체: 얼굴 위치 → 기본자세 → (게임별) 목표반응/억제반응
// 연습을 실제 웹캠 라이브 화면 위에서 직접 따라 해야만 다음 단계로 넘어간다.
// 게임A/B는 4단계(얼굴→기본자세→목표반응→억제연습), 게임C는 6단계(얼굴→기본자세→좌/우/상/하)로
// 구성이 다르지만 진행 엔진(renderStep/updateTutorial/onStepSuccess 등)은 공유한다.
type TutStep = 'face' | 'base_pose' | 'left' | 'right' | 'up' | 'down' | 'target' | 'withhold';

const TUT_STEPS_BY_GAME: Record<TaskType, TutStep[]> = {
    selective: ['face', 'base_pose', 'target', 'withhold'],
    inhibition: ['face', 'base_pose', 'target', 'withhold'],
    interference: ['face', 'base_pose', 'left', 'right', 'up', 'down'],
};

const FACE_HOLD_MS = 900;
const POSE_HOLD_MS = 1500; // 기본자세 유지 시간
const WITHHOLD_HOLD_MS = 3000; // 게임A/B "반응하면 안 돼요" 단계 — 무반응 유지 목표 시간
const ITEM_CYCLE_MS = 500; // 억제/목표 연습 단계에서 아이템이 바뀌는 간격(기획: "한 0.5초 간격")
const TUT_FONT = 'NeoDunggeunmo'; // Code.md 지정 폰트 (index.html @font-face로 등록됨)
const TUT_CAM_ALPHA = 0.55;       // 라이브 카메라 프리뷰 투명도
const MIN_LOADING_MS = 3000;      // 로딩 오버레이 최소 노출 시간 (카메라가 빨리 떠도 최소 이만큼은 보여준다)

const TUT_TITLE: Partial<Record<TutStep, string | null>> = {
    face: null, base_pose: '기본자세',
    left: '쥐잡기', right: '쥐잡기', up: '쥐잡기', down: '쥐잡기',
};
const TUT_GUIDE: Partial<Record<TutStep, string>> = {
    face:      '얼굴을 원 안에 위치시켜주세요',
    base_pose: '양손을 원 안에 위치시켜 주세요',
    left:      '가운데 쥐가 보는 방향에 맞춰 손을 선 위로 들어주세요',
    right:     '가운데 쥐가 보는 방향에 맞춰 손을 선 위로 들어주세요',
    up:        '위를 보고있는 쥐는 양손을 모두 들어주세요',
    down:      '아래를 보고있는 쥐는 양손을 모두 내려주세요',
};
const TUT_MOUSE_KEY: Partial<Record<TutStep, string>> = {
    left: 'g3_tut_mouse_left', right: 'g3_tut_mouse_right',
    up: 'g3_tut_mouse_up', down: 'g3_tut_mouse_down',
};
// 방향 단계에서 실제로 판정할 제스처 — GestureClassifier가 분류하는 값과 동일
const TUT_EXPECTED_GESTURE: Partial<Record<TutStep, GestureEvent>> = {
    left: 'LEFT_RAISE', right: 'RIGHT_RAISE', up: 'ARMS_UP', down: 'HANDS_DOWN',
};

// ── 게임A(장난치기)/게임B(햇살 명당) 전용 — Figma A_1/B_1 game tut 3~4단계 ───
// 3단계: 목표(Go) 반응 연습 / 4단계: 비목표(No-Go) 억제 연습.
// 아이템 자체는 game1Config/game2Config의 실제 레벨0(사전측정) 자극 풀에서 그대로 가져와
// 표시한다 — 튜토리얼과 실게임에서 "같은 자극"을 보게 하기 위함.
const AB_TUT_TEXT: Record<'selective' | 'inhibition', Record<'target' | 'withhold', { title: string; guide: string }>> = {
    selective: {
        target:   { title: '놀기', guide: '파란색 깃털 낚싯대가 나오면 손을 선 위로 들어주세요' },
        withhold: { title: '놀기', guide: '다른 장난감이 나왔을 때는 반응하면 안 돼요' },
    },
    inhibition: {
        target:   { title: '물건 치우기', guide: '좋아하는 물건들이 나오면 손을 선 아래로 내려주세요' },
        withhold: { title: '물건 치우기', guide: '싫어하는 물건들이 나왔을 때는 반응하면 안 돼요' },
    },
};
const AB_TARGET_GESTURE: Record<'selective' | 'inhibition', GestureEvent> = {
    selective: 'ARMS_UP',
    inhibition: 'HANDS_DOWN',
};
// 목표 반응 연습 단계의 시각 방향 — 게임A는 손을 "위로"(ARMS_UP), 게임B는 "아래로"(HANDS_DOWN)
const AB_TARGET_ORIENTATION: Record<'selective' | 'inhibition', 'up' | 'down'> = {
    selective: 'up',
    inhibition: 'down',
};

// Code.md 좌표(left/top/width/height) → 중심좌표로 환산, 1920x1080 캔버스 그대로 사용
const FACE_ZONE  = { cx: 960, cy: 404, rx: 175, ry: 193 };
const HAND_ZONE_L = { cx: 431, cy: 605, rx: 175, ry: 193 };
const HAND_ZONE_R = { cx: 1488, cy: 605, rx: 175, ry: 193 };
const MOUSE_BOX   = { cx: 960, cy: 830, w: 460, h: 460 };
const HAND_ICON   = { w: 220, h: 220 };
// 방향 단계별 손 아이콘 y좌표(기준선 위/아래) — x는 항상 왼쪽=431, 오른쪽=1488 고정
const LINE_Y: Record<'left' | 'right' | 'up' | 'down', number> = { left: 378, right: 378, up: 378, down: 830 };
const HAND_UP_Y = 236;     // 선 위(든 손)
const HAND_BASE_Y = 605;   // 기본자세 위치(내린 손)
const HAND_DOWN_Y = 989;   // 선 아래(내린 손, 'down'/게임B 목표반응 단계 전용)

const ZONE_COLOR_WAIT = 0x989898;
const ZONE_COLOR_OK   = 0x4ade80;

/** 정규화 좌표(0~1)의 점이 화면 좌표 기준 타원 가이드 안에 들어와 있는지 */
function pointInEllipse(normX: number, normY: number, e: { cx: number; cy: number; rx: number; ry: number }): boolean {
    const px = normX * GAME_WIDTH, py = normY * GAME_HEIGHT;
    const nx = (px - e.cx) / e.rx, ny = (py - e.cy) / e.ry;
    return nx * nx + ny * ny <= 1;
}

export default class CameraCheckScene extends Phaser.Scene {
    private gameId: TaskType = 'selective';
    private starting = false;
    // Phaser는 씬 인스턴스를 재사용한다 — ESC로 나갔다 재진입했을 때, 이전 진입에서
    // 걸어둔 initCameraAsync()가 뒤늦게 resolve/reject되어 새 진입의 상태를 덮어쓰지
    // 않도록 세대를 구분한다.
    private initGen = 0;

    // ── 인터랙티브 튜토리얼 상태 (3개 게임 공용) ─────────────────────────────
    private inTutorial = true;
    private tutSteps: TutStep[] = [];
    private tutStepIdx = 0;
    private tutHoldMs = 0;
    private tutStepElapsedMs = 0;
    private tutSuccess = false;
    private tutAdvancing = false;
    private onTutGesture?: (payload: GestureFiredPayload) => void;
    private tutGuideGraphics?: Phaser.GameObjects.Graphics; // face/base_pose 단계의 원 가이드 (상태에 따라 색 갱신)

    // 게임A/B 목표/억제 연습 단계 — 0.5초 간격으로 순환 표시되는 아이템.
    // 실제 아트(assetKey 텍스처)가 로드돼 있으면 이미지를, 없으면 placeholder(색 도형+라벨)를 쓴다.
    private cycleItems: SimpleStimulusDef[] = [];
    private lastCycleIdx = -1;
    private itemImage?: Phaser.GameObjects.Image;
    private itemShape?: Phaser.GameObjects.Ellipse;
    private itemLabel?: Phaser.GameObjects.Text;

    // 튜토리얼 상시 레이어 (카메라 프리뷰 + 배경)
    private camCanvas?: HTMLCanvasElement;
    private camCtx?: CanvasRenderingContext2D;
    private camTexture?: Phaser.Textures.CanvasTexture;
    private tutBg?: Phaser.GameObjects.Image;
    private tutCamImage?: Phaser.GameObjects.Image;
    private tutDotsText?: Phaser.GameObjects.Text;
    private loadingOverlay?: LoadingOverlay;
    private loadingShownAt = 0;
    private tutMusic?: Phaser.Sound.BaseSound;

    // 스텝마다 새로 그려지는 오브젝트 (전환 시 일괄 destroy)
    private stepObjects: Phaser.GameObjects.GameObject[] = [];

    constructor() { super(SCENES.CAMERA_CHECK); }

    init(data: { gameId?: TaskType }): void {
        this.gameId = data.gameId ?? 'selective';
        this.starting = false;
        this.initGen++;
        this.inTutorial = true;
        this.tutSteps = TUT_STEPS_BY_GAME[this.gameId];
        this.tutStepIdx = 0;
        this.tutHoldMs = 0;
        this.tutSuccess = false;
        this.tutAdvancing = false;
    }

    create(): void {
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1a2030);

        this.input.keyboard?.on('keydown-SPACE', () => this.forceStepSuccess());
        // startGame()이 이미 페이드아웃→COGNITIVE_GAME 전환을 진행 중이면 ESC로 끼어들지 않는다
        this.input.keyboard?.on('keydown-ESC', () => { if (!this.starting) this.scene.start(SCENES.GAME_SELECT); });

        this.buildTutorial();

        this.initCameraAsync();
        this.cameras.main.fadeIn(300, 0, 0, 0);
    }

    // ══════════════════════════════════════════════════════════════════════
    // 인터랙티브 튜토리얼 (3개 게임 공용 엔진)
    // ══════════════════════════════════════════════════════════════════════

    private buildTutorial(): void {
        // 배경 — 카메라가 아직 없거나 실패했을 때도 자연스럽게 보이도록 상시 배치.
        // 게임A/B는 인게임과 같은 사전측정 배경을 써서 튜토리얼→본게임이 이어져 보이게 한다.
        const INGAME_BG_BY_GAME: Partial<Record<TaskType, string>> = {
            selective: 'g1_bg_01', inhibition: 'g2_bg_01',
        };
        const ingameBg = INGAME_BG_BY_GAME[this.gameId];
        const bgKey = ingameBg && this.textures.exists(ingameBg) ? ingameBg : 'g3_tut_bg';
        this.tutBg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, bgKey)
            .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

        // 라이브 카메라 프리뷰 (미러링) — Code.md의 'Camera layer'
        this.camCanvas = document.createElement('canvas');
        this.camCanvas.width = 960;
        this.camCanvas.height = 540;
        this.camCtx = this.camCanvas.getContext('2d')!;
        this.camTexture = this.textures.addCanvas('g3_tut_cam', this.camCanvas) as Phaser.Textures.CanvasTexture;
        this.tutCamImage = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'g3_tut_cam')
            .setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setAlpha(0);
        // 카메라 위 반투명 톤 (Code.md: rgba(217,217,217,0.2))
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0xd9d9d9, 0.2);

        this.tutDotsText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 40, '', {
            fontFamily: TUT_FONT, fontSize: '24px', color: '#fbbf24',
        }).setOrigin(0.5);

        // 카메라/MediaPipe(Pose+Hand) 초기화가 끝날 때까지 로딩 화면으로 가림
        this.loadingOverlay = new LoadingOverlay(this);
        this.loadingShownAt = this.time.now;

        this.tutMusic = this.sound.add('music_tutorial');
        this.tutMusic.play({ loop: true, volume: 0.5 });

        this.onTutGesture = (payload: GestureFiredPayload) => {
            const step = this.tutSteps[this.tutStepIdx];
            if (step === 'withhold') {
                // 반응하면 안 되는 단계에서 제스처가 나오면 실수 — 홀드 타이머만 리셋하고 계속 시도
                this.tutHoldMs = 0;
                gestureService.reset();
                return;
            }
            const expected = step === 'target'
                ? AB_TARGET_GESTURE[this.gameId as 'selective' | 'inhibition']
                : TUT_EXPECTED_GESTURE[step];
            if (expected === payload.gesture) {
                this.tutSuccess = true;
            } else {
                // 엉뚱한 손을 먼저 들어도 판정기가 잠기지 않도록 즉시 재무장한다.
                // (GestureClassifier는 한 번 발화하면 중립 자세로 돌아가야 재발화하는데,
                // 튜토리얼에서는 그 대기 없이 바로 다시 시도할 수 있어야 한다)
                gestureService.reset();
            }
        };
        eventBus.on(Events.GESTURE_FIRED, this.onTutGesture);

        this.events.once('shutdown', () => {
            if (this.onTutGesture) eventBus.off(Events.GESTURE_FIRED, this.onTutGesture);
            if (this.camTexture) this.textures.remove('g3_tut_cam');
            this.tutMusic?.destroy(); // ESC로 중간에 나가는 경우까지 포함한 안전망 (destroy로 매니저에서도 제거)
            this.tutMusic = undefined;
        });

        this.renderStep(0);
    }

    private pushStep<T extends Phaser.GameObjects.GameObject>(o: T): T {
        this.stepObjects.push(o);
        return o;
    }

    private renderStep(idx: number): void {
        this.stepObjects.forEach(o => o.destroy());
        this.stepObjects = [];
        this.tutHoldMs = 0;
        this.tutStepElapsedMs = 0;
        this.tutSuccess = false;
        this.tutAdvancing = false;
        this.cycleItems = [];
        this.lastCycleIdx = -1;
        this.itemImage = undefined;
        this.itemShape = undefined;
        this.itemLabel = undefined;
        gestureService.reset();

        const step = this.tutSteps[idx];

        this.tutDotsText?.setText(this.tutSteps.map((_, i) => (i === idx ? '●' : '○')).join('   '));

        const abText = (step === 'target' || step === 'withhold')
            ? AB_TUT_TEXT[this.gameId as 'selective' | 'inhibition'][step]
            : undefined;
        const titleText = abText?.title ?? TUT_TITLE[step] ?? null;
        const guideText = abText?.guide ?? TUT_GUIDE[step] ?? '';

        if (titleText) {
            this.pushStep(this.add.text(GAME_WIDTH / 2, 62, titleText, {
                fontFamily: TUT_FONT, fontSize: '30px', color: '#7e7e7e', fontStyle: 'bold',
            }).setOrigin(0.5));
        }

        this.pushStep(this.add.text(GAME_WIDTH / 2, 128, guideText, {
            fontFamily: TUT_FONT, fontSize: '38px', color: '#ffffff', fontStyle: 'bold', align: 'center',
            stroke: '#00000090', strokeThickness: 5, wordWrap: { width: 1600 },
        }).setOrigin(0.5));

        const g = this.add.graphics();
        this.pushStep(g);

        if (step === 'face') {
            this.tutGuideGraphics = g;
            this.drawDashedEllipse(g, FACE_ZONE.cx, FACE_ZONE.cy, FACE_ZONE.rx, FACE_ZONE.ry, ZONE_COLOR_WAIT, 6);
        } else if (step === 'base_pose') {
            this.tutGuideGraphics = g;
            this.drawDashedEllipse(g, HAND_ZONE_L.cx, HAND_ZONE_L.cy, HAND_ZONE_L.rx, HAND_ZONE_L.ry, ZONE_COLOR_WAIT, 6);
            this.drawDashedEllipse(g, HAND_ZONE_R.cx, HAND_ZONE_R.cy, HAND_ZONE_R.rx, HAND_ZONE_R.ry, ZONE_COLOR_WAIT, 6);
            this.pushStep(this.add.image(HAND_ZONE_L.cx, HAND_ZONE_L.cy, 'g3_tut_hand_1').setDisplaySize(HAND_ICON.w, HAND_ICON.h));
            this.pushStep(this.add.image(HAND_ZONE_R.cx, HAND_ZONE_R.cy, 'g3_tut_hand_2').setDisplaySize(HAND_ICON.w, HAND_ICON.h));
        } else if (step === 'target' || step === 'withhold') {
            this.tutGuideGraphics = undefined;
            this.renderActionVisual(step, g);
        } else {
            this.tutGuideGraphics = undefined;
            // 방향 단계(left/right/up/down, 게임C 전용): 기준선 + 좌/우 손 아이콘 + 가운데 쥐
            const lineY = LINE_Y[step];
            this.drawDashedLine(g, 0, lineY, GAME_WIDTH, lineY, 0xc2c2c2, 6);

            const HAND_Y: Record<'left' | 'right' | 'up' | 'down', { leftY: number; rightY: number }> = {
                left:  { leftY: HAND_UP_Y,   rightY: HAND_BASE_Y },
                right: { leftY: HAND_BASE_Y, rightY: HAND_UP_Y },
                up:    { leftY: HAND_UP_Y,   rightY: HAND_UP_Y },
                down:  { leftY: HAND_DOWN_Y, rightY: HAND_DOWN_Y },
            };
            const { leftY, rightY } = HAND_Y[step];

            this.pushStep(this.add.image(HAND_ZONE_L.cx, leftY, 'g3_tut_hand_1').setDisplaySize(HAND_ICON.w, HAND_ICON.h));
            this.pushStep(this.add.image(HAND_ZONE_R.cx, rightY, 'g3_tut_hand_2').setDisplaySize(HAND_ICON.w, HAND_ICON.h));

            const mouseKey = TUT_MOUSE_KEY[step];
            if (mouseKey) {
                this.pushStep(this.add.image(MOUSE_BOX.cx, MOUSE_BOX.cy, mouseKey).setDisplaySize(MOUSE_BOX.w, MOUSE_BOX.h));
            }
        }
    }

    /**
     * 게임A/B 목표반응(target)/억제연습(withhold) 단계 시각 — 기준선(target만) + 좌우 손
     * 아이콘 + 순환 표시되는 아이템 카드. 아이템은 game1/2Config의 실제 레벨0 자극 풀에서
     * 가져온다(placeholder 도형이라도 실게임과 동일한 이름/색을 보여주기 위함).
     */
    private renderActionVisual(step: 'target' | 'withhold', g: Phaser.GameObjects.Graphics): void {
        const game = this.gameId as 'selective' | 'inhibition';
        const config = gameRegistry[this.gameId];
        const wantGoLike = step === 'target';
        // 최고 레벨 풀에서 가져와 게임에 등장하는 모든 아이템을 미리 보여준다
        // (Figma A_1 tut 4: 비목표 장난감들을 골고루 순환 — 레벨0 풀엔 2종뿐이라 부족)
        const fullPool = config.levels[config.levels.length - 1].pool.items;
        const items = fullPool
            .filter((s): s is SimpleStimulusDef => s.kind === 'SIMPLE')
            .filter(s => (s.targetStatus === 'target' || s.targetStatus === 'go') === wantGoLike);
        this.cycleItems = items;

        if (step === 'target') {
            const orientation = AB_TARGET_ORIENTATION[game];
            const lineY = orientation === 'up' ? LINE_Y.up : LINE_Y.down;
            const handY = orientation === 'up' ? HAND_UP_Y : HAND_DOWN_Y;
            this.drawDashedLine(g, 0, lineY, GAME_WIDTH, lineY, 0xc2c2c2, 6);
            this.pushStep(this.add.image(HAND_ZONE_L.cx, handY, 'g3_tut_hand_1').setDisplaySize(HAND_ICON.w, HAND_ICON.h));
            this.pushStep(this.add.image(HAND_ZONE_R.cx, handY, 'g3_tut_hand_2').setDisplaySize(HAND_ICON.w, HAND_ICON.h));
        } else {
            // 억제 연습: 손은 기본자세(대기 위치)에 그대로 — "반응하지 않기"가 목표라 기준선 없음
            this.pushStep(this.add.image(HAND_ZONE_L.cx, HAND_BASE_Y, 'g3_tut_hand_1').setDisplaySize(HAND_ICON.w, HAND_ICON.h));
            this.pushStep(this.add.image(HAND_ZONE_R.cx, HAND_BASE_Y, 'g3_tut_hand_2').setDisplaySize(HAND_ICON.w, HAND_ICON.h));
        }

        const first = items[0];
        // 실제 아트가 전부 로드돼 있으면 아이템 이미지를 그대로 표시 (게임A: assets/Game A 에셋),
        // 하나라도 없으면 기존 placeholder(흰 카드+색 도형+라벨)로 폴백
        const hasArt = items.length > 0 && items.every(it => this.textures.exists(it.assetKey));
        if (hasArt) {
            this.itemImage = this.pushStep(
                this.add.image(MOUSE_BOX.cx, MOUSE_BOX.cy, first.assetKey).setDisplaySize(MOUSE_BOX.w, MOUSE_BOX.h),
            );
            this.itemShape = undefined;
            this.itemLabel = undefined;
        } else {
            this.itemImage = undefined;
            this.pushStep(this.add.rectangle(MOUSE_BOX.cx, MOUSE_BOX.cy, 360, 360, 0xffffff, 0.92).setStrokeStyle(6, 0x333333));
            this.itemShape = this.pushStep(
                this.add.ellipse(MOUSE_BOX.cx, MOUSE_BOX.cy - 20, 220, 220, first?.placeholderColor ?? 0x888888),
            );
            this.itemLabel = this.pushStep(
                this.add.text(MOUSE_BOX.cx, MOUSE_BOX.cy + 130, first?.label ?? '', {
                    fontFamily: TUT_FONT, fontSize: '28px', color: '#222222', fontStyle: 'bold',
                }).setOrigin(0.5),
            );
        }
    }

    /** target/withhold 단계에서 0.5초 간격으로 표시 아이템을 바꾼다 (기획: "한 0.5초 간격") */
    private updateItemCycle(): void {
        if (this.cycleItems.length <= 1) return;
        const idx = Math.floor(this.tutStepElapsedMs / ITEM_CYCLE_MS) % this.cycleItems.length;
        if (idx === this.lastCycleIdx) return;
        this.lastCycleIdx = idx;
        const it = this.cycleItems[idx];
        if (this.itemImage) {
            this.itemImage.setTexture(it.assetKey).setDisplaySize(MOUSE_BOX.w, MOUSE_BOX.h);
        } else if (this.itemShape && this.itemLabel) {
            this.itemShape.setFillStyle(it.placeholderColor ?? 0x888888);
            this.itemLabel.setText(it.label);
        }
    }

    /** face/base_pose 단계의 원 가이드를 실제 판정 상태에 맞춰 매 프레임 다시 그린다 (초록=충족) */
    private redrawGuideZones(step: 'face' | 'base_pose', leftOrFaceOk: boolean, rightOk: boolean): void {
        const g = this.tutGuideGraphics;
        if (!g) return;
        g.clear();
        if (step === 'face') {
            this.drawDashedEllipse(g, FACE_ZONE.cx, FACE_ZONE.cy, FACE_ZONE.rx, FACE_ZONE.ry,
                leftOrFaceOk ? ZONE_COLOR_OK : ZONE_COLOR_WAIT, 6);
        } else {
            this.drawDashedEllipse(g, HAND_ZONE_L.cx, HAND_ZONE_L.cy, HAND_ZONE_L.rx, HAND_ZONE_L.ry,
                leftOrFaceOk ? ZONE_COLOR_OK : ZONE_COLOR_WAIT, 6);
            this.drawDashedEllipse(g, HAND_ZONE_R.cx, HAND_ZONE_R.cy, HAND_ZONE_R.rx, HAND_ZONE_R.ry,
                rightOk ? ZONE_COLOR_OK : ZONE_COLOR_WAIT, 6);
        }
    }

    private drawDashedEllipse(
        g: Phaser.GameObjects.Graphics, cx: number, cy: number, rx: number, ry: number,
        color: number, thickness: number, dashDeg = 16, gapDeg = 12,
    ): void {
        g.lineStyle(thickness, color, 1);
        let angle = 0;
        while (angle < 360) {
            const a0 = Phaser.Math.DegToRad(angle);
            const a1 = Phaser.Math.DegToRad(Math.min(angle + dashDeg, 360));
            g.beginPath();
            g.moveTo(cx + rx * Math.cos(a0), cy + ry * Math.sin(a0));
            g.lineTo(cx + rx * Math.cos(a1), cy + ry * Math.sin(a1));
            g.strokePath();
            angle += dashDeg + gapDeg;
        }
    }

    private drawDashedLine(
        g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number,
        color: number, thickness: number, dash = 26, gap = 18,
    ): void {
        g.lineStyle(thickness, color, 1);
        const total = Phaser.Math.Distance.Between(x1, y1, x2, y2);
        const dx = (x2 - x1) / total, dy = (y2 - y1) / total;
        let d = 0;
        while (d < total) {
            const seg = Math.min(dash, total - d);
            g.beginPath();
            g.moveTo(x1 + dx * d, y1 + dy * d);
            g.lineTo(x1 + dx * (d + seg), y1 + dy * (d + seg));
            g.strokePath();
            d += dash + gap;
        }
    }

    /** Space 키: 카메라 없이도 현재 단계를 통과 (키보드 폴백) */
    private forceStepSuccess(): void {
        if (this.tutAdvancing) return;
        this.tutSuccess = true;
    }

    private onStepSuccess(): void {
        if (this.tutAdvancing) return;
        this.tutAdvancing = true;

        const step = this.tutSteps[this.tutStepIdx];
        if (step === 'base_pose') gestureService.calibrateFromCurrent();

        const isLast = this.tutStepIdx === this.tutSteps.length - 1;
        this.showEffect(isLast ? 'effect_great' : 'effect_good', () => {
            if (isLast) {
                this.teardownTutorial();
                this.playCountdown(() => this.startGame());
            } else {
                this.tutStepIdx++;
                this.renderStep(this.tutStepIdx);
            }
        });
    }

    /** 튜토리얼을 마치고 실제 게임으로 넘어가기 전 3-2-1-시작 카운트다운 */
    private playCountdown(onComplete: () => void): void {
        const CX = GAME_WIDTH / 2, CY = GAME_HEIGHT / 2;
        const ICON_SIZE = 320;
        const STEPS = ['count_3', 'count_2', 'count_1', 'count_start'] as const;

        const overlay = this.add.rectangle(CX, CY, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.45).setDepth(90);
        if (this.cache.audio.exists('sfx_countdown')) {
            this.sound.play('sfx_countdown', { volume: 0.9 });
        }

        const showStep = (idx: number) => {
            if (idx >= STEPS.length) { overlay.destroy(); onComplete(); return; }
            const key = STEPS[idx];
            if (!this.textures.exists(key)) { this.time.delayedCall(850, () => showStep(idx + 1)); return; }

            const icon = this.add.image(CX, CY, key)
                .setDisplaySize(ICON_SIZE, ICON_SIZE)
                .setDepth(91).setAlpha(0).setScale(1.3);

            this.tweens.add({
                targets: icon, alpha: { from: 0, to: 1 }, scaleX: { from: 1.3, to: 1 }, scaleY: { from: 1.3, to: 1 },
                duration: 200, ease: 'Back.easeOut',
                onComplete: () => {
                    this.time.delayedCall(600, () => {
                        this.tweens.add({
                            targets: icon, alpha: 0, duration: 150,
                            onComplete: () => { icon.destroy(); showStep(idx + 1); },
                        });
                    });
                },
            });
        };
        showStep(0);
    }

    private showEffect(key: string, onDone: () => void): void {
        const fx = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 40, key)
            .setAlpha(0).setScale(0.7).setDepth(50);
        this.tweens.add({
            targets: fx,
            alpha: { from: 0, to: 1 }, scale: { from: 0.7, to: 1 },
            duration: 260, ease: 'Back.easeOut',
            onComplete: () => {
                this.time.delayedCall(600, () => {
                    this.tweens.add({
                        targets: fx, alpha: 0, duration: 220,
                        onComplete: () => { fx.destroy(); onDone(); },
                    });
                });
            },
        });
    }

    private teardownTutorial(): void {
        this.inTutorial = false;
        this.stepObjects.forEach(o => o.destroy());
        this.stepObjects = [];
        [this.tutBg, this.tutCamImage].forEach(img => img?.destroy());
        this.tutDotsText?.destroy();
        this.loadingOverlay?.destroy();
        this.tutMusic?.stop();
        if (this.onTutGesture) { eventBus.off(Events.GESTURE_FIRED, this.onTutGesture); this.onTutGesture = undefined; }
    }

    /** 라이브 카메라 프리뷰를 미러링해서 캔버스 텍스처에 매 프레임 그린다 */
    private drawCameraPreview(): void {
        const video = cameraService.videoElement;
        if (!this.camCtx || !this.camCanvas || !video || video.readyState < 2) return;

        const w = this.camCanvas.width, h = this.camCanvas.height;
        const vw = video.videoWidth, vh = video.videoHeight;

        // 실제 웹캠 해상도가 16:9가 아닐 수 있어 그대로 늘리면 화면비가 깨진다.
        // object-fit: cover와 동일하게 캔버스 비율에 맞춰 잘라낸 뒤 그린다.
        let sx = 0, sy = 0, sw = vw, sh = vh;
        if (vw > 0 && vh > 0) {
            const canvasRatio = w / h;
            const videoRatio = vw / vh;
            if (videoRatio > canvasRatio) {
                sw = vh * canvasRatio;
                sx = (vw - sw) / 2;
            } else {
                sh = vw / canvasRatio;
                sy = (vh - sh) / 2;
            }
        }

        this.camCtx.save();
        this.camCtx.translate(w, 0);
        this.camCtx.scale(-1, 1);
        this.camCtx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
        this.camCtx.restore();
        this.camTexture?.refresh();
        this.tutCamImage?.setAlpha(TUT_CAM_ALPHA);
    }

    // ══════════════════════════════════════════════════════════════════════
    // 카메라/포즈 초기화
    // ══════════════════════════════════════════════════════════════════════

    /** 카메라가 아무리 빨리 떠도 로딩 화면은 최소 MIN_LOADING_MS만큼 보여준 뒤 닫는다 */
    private hideLoadingOverlay(): void {
        const elapsed = this.time.now - this.loadingShownAt;
        const wait = Math.max(0, MIN_LOADING_MS - elapsed);
        this.time.delayedCall(wait, () => this.loadingOverlay?.hide());
    }

    private async initCameraAsync(): Promise<void> {
        const gen = this.initGen;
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
            if (gen !== this.initGen) return; // 그 사이 씬이 재진입돼 낡은 결과가 됨 — 폐기
            this.hideLoadingOverlay();
        } catch {
            if (gen !== this.initGen) return;
            this.hideLoadingOverlay();
        }
    }

    update(_time: number, delta: number): void {
        if (!this.inTutorial) return;

        this.drawCameraPreview();
        this.loadingOverlay?.update(delta);
        if (this.tutAdvancing) return;

        const step = this.tutSteps[this.tutStepIdx];
        const pose = gestureService.getLastPose();
        this.tutStepElapsedMs += delta;
        this.updateItemCycle();

        if (step === 'face' || step === 'base_pose') {
            let holdOk: boolean;
            if (step === 'face') {
                const inZone = !!(pose?.nose && pointInEllipse(pose.nose.x, pose.nose.y, FACE_ZONE));
                holdOk = !!(pose?.visible && pose.nose) && inZone;
                this.redrawGuideZones(step, inZone, inZone);
            } else {
                const leftOk  = !!(pose?.leftWrist  && pointInEllipse(pose.leftWrist.x,  pose.leftWrist.y,  HAND_ZONE_L));
                const rightOk = !!(pose?.rightWrist && pointInEllipse(pose.rightWrist.x, pose.rightWrist.y, HAND_ZONE_R));
                holdOk = !!(pose?.visible && pose.leftWrist && pose.rightWrist && pose.nose) && leftOk && rightOk;
                this.redrawGuideZones(step, leftOk, rightOk);
            }
            if (holdOk || this.tutSuccess) {
                this.tutHoldMs += delta;
            } else {
                this.tutHoldMs = 0;
            }
            const holdTarget = step === 'face' ? FACE_HOLD_MS : POSE_HOLD_MS;
            if (this.tutHoldMs >= holdTarget) this.tutSuccess = true;
        } else if (step === 'withhold') {
            // 반응하면 안 되는 단계 — 아무 제스처도 없이 WITHHOLD_HOLD_MS만큼 버티면 성공.
            // 제스처가 발생하면 onTutGesture에서 tutHoldMs를 0으로 리셋한다.
            this.tutHoldMs += delta;
            if (this.tutHoldMs >= WITHHOLD_HOLD_MS) this.tutSuccess = true;
        }
        // target/left/right/up/down 단계는 GESTURE_FIRED 이벤트(onTutGesture)로만 tutSuccess가 켜진다

        if (this.tutSuccess) this.onStepSuccess();
    }

    private startGame(): void {
        if (this.starting) return;
        this.starting = true;
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            this.scene.start(SCENES.COGNITIVE_GAME, { gameId: this.gameId });
        });
    }
}
