import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import { buildFinalReport } from '../systems/report/ReportBuilder';
import { reportSink } from '../config/reportSink';
import { fetchAiTip } from '../systems/report/aiTip';
import type { TaskType } from '../systems/trial/types';

/**
 * 3게임 완료 → 집중냥 유형 리포트 화면.
 * assets/report/Code.md(Figma "Report Frame") 스펙을 따르는 카드형 레이아웃:
 * 캐릭터 이미지 + 유형 이름 + 3개 영역 점수 막대 + 설명 문단 + "AI의 Tip" (LLM 생성 한 줄).
 *
 * SessionEndingScene(게임 1개 종료 시 공용 엔딩)이 3게임 모두 끝났을 때만 이 씬으로
 * 보내므로, 여기 도달했다는 것 자체가 항상 allCompleted() === true를 뜻한다.
 */
export default class ResultScene extends Phaser.Scene {
    // Code.md의 "Report Frame"(869x1067) 좌표계를 화면에 맞게 축소 배치하는 변환 계수.
    // 위로는 헤더 문구, 아래로는 고지문구+"처음으로" 버튼을 놓을 여백을 남기기 위해 1보다 작게 잡는다.
    private static readonly SCALE = 0.77;
    private static readonly CARD_ORIGIN_X = (GAME_WIDTH - 869 * ResultScene.SCALE) / 2;
    private static readonly CARD_ORIGIN_Y = 100;
    private static readonly CARD_BOTTOM = ResultScene.CARD_ORIGIN_Y + 1067 * ResultScene.SCALE;

    constructor() {
        super(SCENES.RESULT);
    }

    create(): void {
        this.buildFinalTypeReport();
        this.cameras.main.fadeIn(400, 0, 0, 0);
    }

    /** Code.md 프레임 좌표 → 화면 좌표 */
    private x(v: number): number { return ResultScene.CARD_ORIGIN_X + v * ResultScene.SCALE; }
    private y(v: number): number { return ResultScene.CARD_ORIGIN_Y + v * ResultScene.SCALE; }
    private len(v: number): number { return v * ResultScene.SCALE; }

    private buildFinalTypeReport(): void {
        const results = sessionStore.getAllResults()!;
        const report = buildFinalReport(sessionStore.getIds(), results);

        // 저장은 백그라운드로 (화면 표시는 즉시)
        reportSink.submit(report).catch(err => console.warn('[ResultScene] 리포트 저장 실패:', err));

        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x232038);

        this.add.text(GAME_WIDTH / 2, 45, '오늘의 집중냥은?', {
            fontSize: '32px', color: '#94a3b8',
        }).setOrigin(0.5);

        // ── Rectangle 7: 카드 배경 (869x1033, radius 45, top: 16) ───────────
        // Phaser의 기본 Rectangle 도형은 둥근 모서리를 지원하지 않으므로 graphics로 직접 그린다
        const cardW = this.len(869);
        const cardH = this.len(1033);
        const cardGfx = this.add.graphics();
        cardGfx.fillStyle(0xffffff, 1);
        cardGfx.fillRoundedRect(this.x(0), this.y(16), cardW, cardH, this.len(45));

        // ── Type_X 캐릭터 이미지 (307x303 at 37,59, radius 37) ──────────────
        const imgKey = report.type_result.image_key;
        const imgSize = this.len(307);
        const imgX = this.x(37);
        const imgY = this.y(59);
        const imgMaskGfx = this.make.graphics({ x: 0, y: 0 });
        imgMaskGfx.fillRoundedRect(imgX, imgY, imgSize, this.len(303), this.len(37));
        const imgMask = imgMaskGfx.createGeometryMask();
        const typeImg = this.add.image(imgX + imgSize / 2, imgY + this.len(303) / 2, imgKey);
        typeImg.setDisplaySize(imgSize, this.len(303));
        typeImg.setMask(imgMask);

        // ── 유형 이름 (454x324 at 378,48, ABeeZee 32px) ─────────────────────
        this.add.text(this.x(378), this.y(48), report.type_result.type_name, {
            fontSize: `${this.len(34)}px`, color: '#111010', fontStyle: 'bold',
            wordWrap: { width: this.len(454) }, lineSpacing: this.len(10),
        });

        // ── 3개 영역 점수 막대 + 라벨 (Code.md 좌표 그대로: 단순선택/억제지속/간섭선택) ──
        const domainBars: { taskType: TaskType; label: string; score: number; barX: number; iconX: number }[] = [
            { taskType: 'selective', label: '단순선택', score: report.scores.selective_score, barX: 132, iconX: 125 },
            { taskType: 'inhibition', label: '억제지속', score: report.scores.inhibition_score, barX: 376, iconX: 369 },
            { taskType: 'interference', label: '간섭선택', score: report.scores.interference_score, barX: 620, iconX: 613 },
        ];
        const iconColors: Record<TaskType, number> = { selective: 0x60a5fa, inhibition: 0xf472b6, interference: 0xfbbf24 };
        for (const d of domainBars) {
            // 아이콘 자리 (Figma의 Cat_* 원형 아이콘 자산이 없어 색상 원으로 대체)
            const iconSize = this.len(131);
            this.add.circle(this.x(d.iconX) + iconSize / 2, this.y(387) + iconSize / 2, iconSize / 2, iconColors[d.taskType])
                .setAlpha(0.85);

            // 점수 막대: 트랙(연회색) + 실제 점수만큼 채워지는 초록 막대
            const barW = this.len(117);
            const barH = this.len(10);
            const barX = this.x(d.barX);
            const barY = this.y(533);
            const trackGfx = this.add.graphics();
            trackGfx.fillStyle(0xe5e7eb, 1);
            trackGfx.fillRoundedRect(barX, barY, barW, barH, this.len(4));
            trackGfx.lineStyle(Math.max(1, this.len(1)), 0x000000, 1);
            trackGfx.strokeRoundedRect(barX, barY, barW, barH, this.len(4));

            const fillW = Math.max(this.len(4) * 2, barW * (d.score / 100));
            const fillGfx = this.add.graphics();
            fillGfx.fillStyle(0xacffa1, 1);
            fillGfx.fillRoundedRect(barX, barY, fillW, barH, this.len(4));

            this.add.text(this.x(d.barX) + this.len(107) / 2, this.y(513) + this.len(15) / 2, d.label, {
                fontSize: `${this.len(17)}px`, color: '#000000',
            }).setOrigin(0.5);
        }

        // ── 설명 문단 (776x203 at 30,619, Inter 24px) ───────────────────────
        this.add.text(this.x(30), this.y(619), report.type_result.body, {
            fontSize: `${this.len(24)}px`, color: '#000000',
            wordWrap: { width: this.len(776) }, lineSpacing: this.len(6),
        });

        // ── AI의 Tip (776x128 at 30,874, Inter 24px) — LLM이 비동기로 생성 ──
        const tipText = this.add.text(this.x(30), this.y(874), 'AI의 Tip: 생성하고 있어요...', {
            fontSize: `${this.len(24)}px`, color: '#000000', fontStyle: 'italic',
            wordWrap: { width: this.len(776) }, lineSpacing: this.len(6),
        });
        fetchAiTip(report.type_result.type_name, report.type_result.body, {
            selective: report.scores.selective_score,
            inhibition: report.scores.inhibition_score,
            interference: report.scores.interference_score,
        }).then(tip => {
            tipText.setText(`AI의 Tip: ${tip}`);
            tipText.setFontStyle('normal');
        });

        // 필수 고지 문구 — Code.md 스펙엔 없지만 연구/윤리적 고지 목적으로 카드 하단에 유지
        let footerY = ResultScene.CARD_BOTTOM + 12;
        this.add.text(GAME_WIDTH / 2, footerY, report.disclaimer, {
            fontSize: '15px', color: '#94a3b8',
            wordWrap: { width: 1700 }, align: 'center',
        }).setOrigin(0.5, 0);
        footerY += 22;

        if (report.result_quality === 'low') {
            this.add.text(GAME_WIDTH / 2, footerY, '오늘 결과는 동작 인식이 일부 불안정했을 수 있어 참고용으로만 봐주세요.', {
                fontSize: '15px', color: '#f87171',
                wordWrap: { width: 1700 }, align: 'center',
            }).setOrigin(0.5, 0);
        }

        this.buildButton(GAME_WIDTH / 2, GAME_HEIGHT - 50, '처음으로', 0x3b82f6, () => {
            // 다음 참가자를 위해 로그인 정보까지 완전히 초기화하고 로그인 화면으로 되돌아간다
            sessionStore.reset();
            this.scene.start(SCENES.LOGIN);
        });
    }

    private buildButton(x: number, y: number, label: string, color: number, onClick: () => void): void {
        const btn = this.add.rectangle(x, y, 340, 68, color)
            .setInteractive({ useHandCursor: true });
        this.add.text(x, y, label, {
            fontSize: '26px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);
        btn.on('pointerover', () => btn.setScale(1.04));
        btn.on('pointerout', () => btn.setScale(1));
        btn.once('pointerdown', onClick);
    }
}
