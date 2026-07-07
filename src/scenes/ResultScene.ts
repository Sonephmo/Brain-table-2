import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import { buildFinalReport } from '../systems/report/ReportBuilder';
import { reportSink } from '../config/reportSink';
import { gameRegistry, GAME_ORDER } from '../config/gameRegistry';

export default class ResultScene extends Phaser.Scene {
    constructor() {
        super(SCENES.RESULT);
    }

    create(): void {
        if (sessionStore.allCompleted()) {
            this.buildFinalTypeReport();
        } else {
            this.buildInterimScreen();
        }
        this.cameras.main.fadeIn(400, 0, 0, 0);
    }

    // ── 중간 화면: 아직 게임이 남았을 때 — 지금까지 마친 게임의 성취 리포트 표시 ──
    private buildInterimScreen(): void {
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x1e2433);

        const done = sessionStore.completedCount();
        this.add.text(GAME_WIDTH / 2, 220, `${done} / 3 훈련 완료!`, {
            fontSize: '64px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);

        // 완료한 게임의 도달 난이도 — 1개만 끝났어도 바로 확인 가능 (점수/비율은 노출 금지, 최종 리포트와 동일 원칙)
        const doneGames = GAME_ORDER.filter(g => sessionStore.isGameCompleted(g));
        if (doneGames.length > 0) {
            const levels = doneGames
                .map(g => `${gameRegistry[g].title} Lv.${sessionStore.getResult(g)?.highestLevelReached ?? 0}`)
                .join('   ');
            this.add.text(GAME_WIDTH / 2, 330, `도달 난이도  —  ${levels}`, {
                fontSize: '26px', color: '#4ade80', fontStyle: 'bold',
            }).setOrigin(0.5);
        }

        const remaining = GAME_ORDER.filter(g => !sessionStore.isGameCompleted(g))
            .map(g => gameRegistry[g].title).join(', ');
        this.add.text(GAME_WIDTH / 2, 410, `남은 훈련: ${remaining}`, {
            fontSize: '34px', color: '#fbbf24',
        }).setOrigin(0.5);

        this.add.text(GAME_WIDTH / 2, 490, '3개를 모두 마치면 나의 집중냥 유형이 나와요!', {
            fontSize: '28px', color: '#94a3b8',
        }).setOrigin(0.5);

        this.buildButton(GAME_WIDTH / 2, 660, '다음 훈련 하러 가기', 0x3b82f6, () => {
            this.scene.start(SCENES.GAME_SELECT);
        });

        this.input.keyboard?.once('keydown-SPACE', () => this.scene.start(SCENES.GAME_SELECT));
    }

    // ── 최종 화면: 3게임 완료 → 집중냥 유형 리포트 ─────────────────────────
    private buildFinalTypeReport(): void {
        const results = sessionStore.getAllResults()!;
        const report = buildFinalReport(sessionStore.getIds(), results);

        // 저장은 백그라운드로 (화면 표시는 즉시)
        reportSink.submit(report).catch(err => console.warn('[ResultScene] 리포트 저장 실패:', err));

        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x232038);

        this.add.text(GAME_WIDTH / 2, 110, '오늘의 집중냥은?', {
            fontSize: '44px', color: '#94a3b8',
        }).setOrigin(0.5);

        this.add.text(GAME_WIDTH / 2, 200, `🐱 ${report.type_result.type_name}`, {
            fontSize: '76px', color: '#fbbf24', fontStyle: 'bold',
        }).setOrigin(0.5);

        this.add.text(GAME_WIDTH / 2, 330, report.type_result.summary, {
            fontSize: '30px', color: '#e2e8f0',
            wordWrap: { width: 1300 }, align: 'center', lineSpacing: 10,
        }).setOrigin(0.5);

        // 3축 카드: 상대적 강점 / 균형 기능 / 성장 포인트
        const cards: { title: string; label: string; color: number }[] = [
            { title: '상대적 강점', label: report.type_result.strength_label, color: 0x4ade80 },
            { title: '균형 기능', label: report.type_result.balanced_label, color: 0x60a5fa },
            { title: '성장 포인트', label: report.type_result.growth_label, color: 0xf472b6 },
        ];
        const cardW = 380, gap = 50;
        const startX = GAME_WIDTH / 2 - cardW - gap;
        cards.forEach((c, i) => {
            const cx = startX + i * (cardW + gap);
            this.add.rectangle(cx, 500, cardW, 150, 0x2e2a4a).setStrokeStyle(3, c.color);
            this.add.text(cx, 465, c.title, { fontSize: '24px', color: '#94a3b8' }).setOrigin(0.5);
            this.add.text(cx, 520, c.label, { fontSize: '36px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
        });

        this.add.text(GAME_WIDTH / 2, 640, `추천 미션: ${report.type_result.mission}`, {
            fontSize: '32px', color: '#fbbf24',
        }).setOrigin(0.5);

        // 게임별 도달 레벨 (성취감용 — 점수·비율은 노출 금지)
        const levels = report.game_results
            .map(g => `${gameRegistry[g.game_id].title} Lv.${g.highest_level_reached}`)
            .join('   ');
        this.add.text(GAME_WIDTH / 2, 720, `도달 난이도  —  ${levels}`, {
            fontSize: '24px', color: '#94a3b8',
        }).setOrigin(0.5);

        // 필수 고지 문구 (명세 13-2)
        this.add.text(GAME_WIDTH / 2, 880, report.disclaimer, {
            fontSize: '20px', color: '#64748b',
            wordWrap: { width: 1500 }, align: 'center',
        }).setOrigin(0.5);

        // 명세 18-5/19: 동작 인식이 불안정했으면(result_quality === 'low') 참고용 안내 추가
        if (report.result_quality === 'low') {
            this.add.text(GAME_WIDTH / 2, 915, '오늘 결과는 동작 인식이 일부 불안정했을 수 있어 참고용으로만 봐주세요.', {
                fontSize: '20px', color: '#f87171',
                wordWrap: { width: 1500 }, align: 'center',
            }).setOrigin(0.5);
        }

        this.buildButton(GAME_WIDTH / 2, 980, '처음으로', 0x3b82f6, () => {
            sessionStore.startNewSession();
            this.scene.start(SCENES.INTRO);
        });
    }

    private buildButton(x: number, y: number, label: string, color: number, onClick: () => void): void {
        const btn = this.add.rectangle(x, y, 420, 84, color)
            .setInteractive({ useHandCursor: true });
        this.add.text(x, y, label, {
            fontSize: '32px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);
        btn.on('pointerover', () => btn.setScale(1.04));
        btn.on('pointerout', () => btn.setScale(1));
        btn.once('pointerdown', onClick);
    }
}
