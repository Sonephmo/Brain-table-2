import type { TaskType } from '../systems/trial/types';
import type { GameResult } from '../systems/report/ReportBuilder';

/**
 * 한 참가자의 부스 세션 동안 3개 게임 결과를 누적한다.
 * 3개가 모두 모이면 최종 유형 리포트를 만들 수 있다.
 */
class SessionStore {
    private participantId = '';
    private sessionId = '';
    private results = new Map<TaskType, GameResult>();

    /** 새 참가자 시작 (인트로 → 게임선택 진입 시) */
    startNewSession(): void {
        const now = new Date();
        const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
        this.participantId = `AC_${rand}`;
        this.sessionId = `S_${ymd}_${rand}`;
        this.results.clear();
    }

    getIds(): { participantId: string; sessionId: string } {
        if (!this.participantId) this.startNewSession();
        return { participantId: this.participantId, sessionId: this.sessionId };
    }

    recordGameResult(result: GameResult): void {
        this.results.set(result.gameId, result);
    }

    getResult(gameId: TaskType): GameResult | undefined {
        return this.results.get(gameId);
    }

    isGameCompleted(gameId: TaskType): boolean {
        return this.results.has(gameId);
    }

    completedCount(): number {
        return this.results.size;
    }

    allCompleted(): boolean {
        return this.results.size >= 3;
    }

    getAllResults(): Record<TaskType, GameResult> | null {
        const s = this.results.get('selective');
        const i = this.results.get('inhibition');
        const f = this.results.get('interference');
        if (!s || !i || !f) return null;
        return { selective: s, inhibition: i, interference: f };
    }
}

export const sessionStore = new SessionStore();
