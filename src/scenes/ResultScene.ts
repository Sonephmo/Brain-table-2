import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT, LAYER_DEPTH } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import { buildFinalReport } from '../systems/report/ReportBuilder';
import { reportSink } from '../config/reportSink';
import { fetchAiTip } from '../systems/report/aiTip';
import { gestureService } from '../input/GestureService';
import { HandCursor } from '../ui/HandCursor';
import type { TaskType } from '../systems/trial/types';

// Code.md(assets/report/Code.md) 지정 폰트를 전부 이 폰트 하나로 통일 (index.html @font-face로 등록됨)
const FONT = 'NeoDunggeunmo';

/**
 * 3게임 완료 → 집중냥 유형 리포트 화면.
 * assets/report/Code.md(Figma "Report Frame") 스펙을 기반으로 한 카드형 레이아웃이며,
 * Front(캐릭터+유형이름+3개 영역 점수 막대)/Back(설명 문단+"AI의 Tip") 두 면으로 구성된다.
 * 카드를 클릭하거나(마우스) 주먹을 쥐면(웹캠 제스처) 뒤집힌다.
 */
export default class ResultScene extends Phaser.Scene {
    // Code.md의 "Report Frame"(869x1067) 좌표계를 화면에 맞게 축소 배치하는 변환 계수.
    // 위로는 헤더 문구, 아래로는 고지문구+"처음으로" 버튼을 놓을 여백을 남기기 위해 1보다 작게 잡는다.
    private static readonly SCALE = 0.77;
    private static readonly CARD_ORIGIN_X = (GAME_WIDTH - 869 * ResultScene.SCALE) / 2;
    private static readonly CARD_ORIGIN_Y = 100;
    private static readonly CARD_BOTTOM = ResultScene.CARD_ORIGIN_Y + 1067 * ResultScene.SCALE;
    // 카드(둥근 흰 배경, Rectangle 7)의 프레임 기준 중심 좌표 — Front/Back 컨테이너를
    // 이 지점에 두면 플립 애니메이션(scaleX 트윈)이 카드 정중앙을 축으로 회전하는 것처럼 보인다.
    private static readonly RECT_CENTER_FX = 869 / 2;
    private static readonly RECT_CENTER_FY = 16 + 1033 / 2;

    private frontContainer!: Phaser.GameObjects.Container;
    private backContainer!: Phaser.GameObjects.Container;
    private showingBack = false;
    private flipping = false;
    private handCursor!: HandCursor;
    private cardHitRect!: Phaser.Geom.Rectangle;

    constructor() {
        super(SCENES.RESULT);
    }

    create(): void {
        this.buildFinalTypeReport();
        this.cameras.main.fadeIn(400, 0, 0, 0);
    }

    update(_time: number, delta: number): void {
        const pose = gestureService.getLastPose();
        let isOverCard = false;
        if (pose?.visible && pose.handCenter) {
            isOverCard = this.cardHitRect.contains(pose.handCenter.x * GAME_WIDTH, pose.handCenter.y * GAME_HEIGHT);
        }
        // 카드 위에서 주먹을 HOLD_MS만큼 유지하면 플립 (게임 내 손 커서와 동일한 홀드 UX)
        if (this.handCursor.update(delta, isOverCard) && isOverCard) {
            this.flipCard();
        }
    }

    /** 프레임(Code.md) 좌표 → 카드 중심 기준 로컬 좌표 (Front/Back 컨테이너 자식 배치용) */
    private flx(v: number): number { return (v - ResultScene.RECT_CENTER_FX) * ResultScene.SCALE; }
    private fly(v: number): number { return (v - ResultScene.RECT_CENTER_FY) * ResultScene.SCALE; }
    private len(v: number): number { return v * ResultScene.SCALE; }

    private buildFinalTypeReport(): void {
        const results = sessionStore.getAllResults()!;
        const report = buildFinalReport(sessionStore.getIds(), results);

        // 저장은 백그라운드로 (화면 표시는 즉시)
        reportSink.submit(report).catch(err => console.warn('[ResultScene] 리포트 저장 실패:', err));

        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x232038);

        this.add.text(GAME_WIDTH / 2, 45, '오늘의 집중냥은?', {
            fontFamily: FONT, fontSize: '32px', color: '#94a3b8',
        }).setOrigin(0.5);

        const cardW = this.len(869);
        const cardH = this.len(1033);
        const containerCx = ResultScene.CARD_ORIGIN_X + ResultScene.RECT_CENTER_FX * ResultScene.SCALE;
        const containerCy = ResultScene.CARD_ORIGIN_Y + ResultScene.RECT_CENTER_FY * ResultScene.SCALE;

        this.frontContainer = this.add.container(containerCx, containerCy, this.buildFrontFace(report));
        this.backContainer = this.add.container(containerCx, containerCy, this.buildBackFace(report))
            .setVisible(false);

        // 클릭(마우스/터치)으로도 플립 — 카드 전체를 덮는 투명 히트영역
        this.add.rectangle(containerCx, containerCy, cardW, cardH, 0x000000, 0)
            .setInteractive({ useHandCursor: true })
            .setDepth(1000)
            .on('pointerdown', () => this.flipCard());

        // 주먹쥐기 판정용 히트영역 (화면 좌표 기준, 카드와 동일한 사각형)
        this.cardHitRect = new Phaser.Geom.Rectangle(
            ResultScene.CARD_ORIGIN_X, ResultScene.CARD_ORIGIN_Y + this.len(16), cardW, cardH,
        );

        this.handCursor = new HandCursor(this);
        this.events.once('shutdown', () => this.handCursor.destroy());

        // 필수 고지 문구 — Code.md 스펙엔 없지만 연구/윤리적 고지 목적으로 카드 하단에 유지
        let footerY = ResultScene.CARD_BOTTOM + 12;
        this.add.text(GAME_WIDTH / 2, footerY, report.disclaimer, {
            fontFamily: FONT, fontSize: '15px', color: '#94a3b8',
            wordWrap: { width: 1700 }, align: 'center',
        }).setOrigin(0.5, 0);
        footerY += 22;

        if (report.result_quality === 'low') {
            this.add.text(GAME_WIDTH / 2, footerY, '오늘 결과는 동작 인식이 일부 불안정했을 수 있어 참고용으로만 봐주세요.', {
                fontFamily: FONT, fontSize: '15px', color: '#f87171',
                wordWrap: { width: 1700 }, align: 'center',
            }).setOrigin(0.5, 0);
        }

        this.buildButton(GAME_WIDTH / 2, GAME_HEIGHT - 50, '처음으로', 0x3b82f6, () => {
            // 다음 참가자를 위해 로그인 정보까지 완전히 초기화하고 로그인 화면으로 되돌아간다
            sessionStore.reset();
            this.scene.start(SCENES.LOGIN);
        });
    }

    /** Front: 캐릭터 이미지 + 유형 이름 + 3개 영역 점수 막대 + 뒤집기 안내 */
    private buildFrontFace(report: ReturnType<typeof buildFinalReport>): Phaser.GameObjects.GameObject[] {
        const children: Phaser.GameObjects.GameObject[] = [];
        const push = (o: Phaser.GameObjects.GameObject) => { children.push(o); return o; };

        // Rectangle 7 (869x1033, radius 45, top:16)
        const bg = this.add.graphics();
        bg.fillStyle(0xffffff, 1);
        bg.fillRoundedRect(this.flx(0), this.fly(16), this.len(869), this.len(1033), this.len(45));
        push(bg);

        // Type_X 캐릭터 이미지 (307x303 at 37,59) — 애니메이션 중 마스크가 어긋나는 것을 피하기 위해
        // 둥근 모서리 마스킹은 적용하지 않는다 (컨테이너 스케일 트윈과 지오메트리 마스크는 함께 쓰기 까다롭다)
        const imgSize = this.len(307);
        const typeImg = this.add.image(
            this.flx(37) + imgSize / 2, this.fly(59) + this.len(303) / 2, report.type_result.image_key,
        ).setDisplaySize(imgSize, this.len(303));
        push(typeImg);

        // 유형 이름 (454x324 at 378,48)
        push(this.add.text(this.flx(378), this.fly(48), report.type_result.type_name, {
            fontFamily: FONT, fontSize: `${this.len(30)}px`, color: '#111010',
            wordWrap: { width: this.len(454) }, lineSpacing: this.len(10),
        }));

        // 3개 영역 점수 막대 + 라벨 (Code.md 좌표 그대로: 단순선택/억제지속/간섭선택)
        const catKey: Record<TaskType, string> = {
            selective: 'report_cat_selective', inhibition: 'report_cat_inhibition', interference: 'report_cat_interference',
        };
        const domainBars: { taskType: TaskType; label: string; score: number; barX: number; iconX: number }[] = [
            { taskType: 'selective', label: '단순선택', score: report.scores.selective_score, barX: 132, iconX: 125 },
            { taskType: 'inhibition', label: '억제지속', score: report.scores.inhibition_score, barX: 376, iconX: 369 },
            { taskType: 'interference', label: '간섭선택', score: report.scores.interference_score, barX: 620, iconX: 613 },
        ];
        for (const d of domainBars) {
            const iconSize = this.len(131);
            push(this.add.image(this.flx(d.iconX) + iconSize / 2, this.fly(387) + iconSize / 2, catKey[d.taskType])
                .setDisplaySize(iconSize, iconSize));

            const barW = this.len(117);
            const barH = this.len(10);
            const barX = this.flx(d.barX);
            const barY = this.fly(533);
            const trackGfx = this.add.graphics();
            trackGfx.fillStyle(0xe5e7eb, 1);
            trackGfx.fillRoundedRect(barX, barY, barW, barH, this.len(4));
            trackGfx.lineStyle(Math.max(1, this.len(1)), 0x000000, 1);
            trackGfx.strokeRoundedRect(barX, barY, barW, barH, this.len(4));
            push(trackGfx);

            const fillW = Math.max(this.len(4) * 2, barW * (d.score / 100));
            const fillGfx = this.add.graphics();
            fillGfx.fillStyle(0xacffa1, 1);
            fillGfx.fillRoundedRect(barX, barY, fillW, barH, this.len(4));
            push(fillGfx);

            push(this.add.text(this.flx(d.barX) + this.len(107) / 2, this.fly(513) + this.len(15) / 2, d.label, {
                fontFamily: FONT, fontSize: `${this.len(20)}px`, color: '#000000',
            }).setOrigin(0.5));
        }

        // 뒤집기 안내 — 카드 하단의 남는 공간에 배치, 기존 손 커서 아이콘 재사용
        const hintY = this.fly(760);
        if (this.textures.exists('cursor_grab')) {
            push(this.add.image(this.flx(434.5) - this.len(150), hintY, 'cursor_grab').setDisplaySize(this.len(70), this.len(70)));
        }
        push(this.add.text(this.flx(434.5) - this.len(100), hintY, '카드를 클릭하거나\n주먹을 쥐면 뒤집혀요!', {
            fontFamily: FONT, fontSize: `${this.len(24)}px`, color: '#475569', align: 'left', lineSpacing: this.len(6),
        }).setOrigin(0, 0.5));

        return children;
    }

    /** Back: 설명 문단 + "AI의 Tip" (LLM이 비동기로 생성) */
    private buildBackFace(report: ReturnType<typeof buildFinalReport>): Phaser.GameObjects.GameObject[] {
        const children: Phaser.GameObjects.GameObject[] = [];
        const push = (o: Phaser.GameObjects.GameObject) => { children.push(o); return o; };

        // 앞면과 살짝 다른 톤으로 "뒷면"임을 시각적으로 구분
        const bg = this.add.graphics();
        bg.fillStyle(0xf7f5f0, 1);
        bg.fillRoundedRect(this.flx(0), this.fly(16), this.len(869), this.len(1033), this.len(45));
        push(bg);

        // 뒤집어도 어떤 유형인지 바로 알 수 있게 상단에 유형 이름을 다시 표시
        const titleText = this.add.text(this.flx(30), this.fly(48), report.type_result.type_name, {
            fontFamily: FONT, fontSize: `${this.len(26)}px`, color: '#111010',
            wordWrap: { width: this.len(809) },
        });
        push(titleText);
        const titleBottom = titleText.y + titleText.height;

        // 설명 문단
        const bodyText = this.add.text(this.flx(30), titleBottom + this.len(24), report.type_result.body, {
            fontFamily: FONT, fontSize: `${this.len(24)}px`, color: '#000000',
            wordWrap: { width: this.len(776) }, lineSpacing: this.len(8),
        });
        push(bodyText);
        const bodyBottom = bodyText.y + bodyText.height;

        // AI의 Tip — LLM이 비동기로 생성. 본문 길이에 따라 겹치지 않도록 실제 측정된 높이 아래에 배치
        const tipText = this.add.text(this.flx(30), bodyBottom + this.len(36), 'AI의 Tip: 생성하고 있어요...', {
            fontFamily: FONT, fontSize: `${this.len(24)}px`, color: '#0f766e', fontStyle: 'italic',
            wordWrap: { width: this.len(776) }, lineSpacing: this.len(8),
        });
        push(tipText);
        fetchAiTip(report.type_result.type_name, report.type_result.body, {
            selective: report.scores.selective_score,
            inhibition: report.scores.inhibition_score,
            interference: report.scores.interference_score,
        }).then(tip => {
            tipText.setText(`AI의 Tip: ${tip}`);
            tipText.setFontStyle('normal');
        });

        // 뒤집기 안내 (다시 앞면으로)
        const hintY = this.fly(1010);
        if (this.textures.exists('cursor_grab')) {
            push(this.add.image(this.flx(60), hintY, 'cursor_grab').setDisplaySize(this.len(50), this.len(50)));
        }
        push(this.add.text(this.flx(100), hintY, '다시 클릭/주먹쥐기로 앞면 보기', {
            fontFamily: FONT, fontSize: `${this.len(18)}px`, color: '#64748b',
        }).setOrigin(0, 0.5));

        return children;
    }

    /** 카드 뒤집기 애니메이션 — scaleX를 1→0→1로 트윈하며 0인 순간 앞/뒤 컨테이너를 교체한다 */
    private flipCard(): void {
        if (this.flipping) return;
        this.flipping = true;
        this.tweens.add({
            targets: [this.frontContainer, this.backContainer],
            scaleX: 0,
            duration: 160,
            ease: 'Cubic.easeIn',
            onComplete: () => {
                this.showingBack = !this.showingBack;
                this.frontContainer.setVisible(!this.showingBack);
                this.backContainer.setVisible(this.showingBack);
                this.tweens.add({
                    targets: [this.frontContainer, this.backContainer],
                    scaleX: 1,
                    duration: 160,
                    ease: 'Cubic.easeOut',
                    onComplete: () => { this.flipping = false; },
                });
            },
        });
    }

    private buildButton(x: number, y: number, label: string, color: number, onClick: () => void): void {
        const btn = this.add.rectangle(x, y, 340, 68, color)
            .setInteractive({ useHandCursor: true })
            .setDepth(LAYER_DEPTH.MODAL_UI);
        this.add.text(x, y, label, {
            fontFamily: FONT, fontSize: '26px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5).setDepth(LAYER_DEPTH.MODAL_UI);
        btn.on('pointerover', () => btn.setScale(1.04));
        btn.on('pointerout', () => btn.setScale(1));
        btn.once('pointerdown', onClick);
    }
}
