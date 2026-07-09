import type { InputMode, TaskType } from '../systems/trial/types';
import type { GameResult } from '../systems/report/ReportBuilder';

/**
 * 한 참가자의 부스 세션 동안 3개 게임 결과를 누적한다.
 * 3개가 모두 모이면 최종 유형 리포트를 만들 수 있다.
 */
class SessionStore {
    private participantId = '';
    private nickname = '';
    private sessionId = '';
    private results = new Map<TaskType, GameResult>();
    // 판정 모드 (1=gesture 동작인식 / 2=zone 구역판정) — 인게임 1/2키로 전환되며
    // 같은 세션의 다음 게임에도 유지된다. 다음 참가자(reset)에서는 기본값으로 복귀.
    private inputMode: InputMode = 'gesture';
    // 로그인 응답에 담겨 온, 이 계정의 "지난번" 플레이 기록 — 메인화면 환영 UI에 표시
    private lastPlayedGame: TaskType | null = null;
    private lastPlayedAt: string | null = null;

    /** LoginScene에서 로그인 성공 시 호출 — 계정의 영구 participantId와 지난 플레이 기록을 연결한다 */
    setIdentity(
        participantId: string, nickname: string,
        lastPlayedGame: TaskType | null = null, lastPlayedAt: string | null = null,
    ): void {
        this.participantId = participantId;
        this.nickname = nickname;
        this.lastPlayedGame = lastPlayedGame;
        this.lastPlayedAt = lastPlayedAt;
    }

    getNickname(): string {
        return this.nickname;
    }

    /** 로그인 시점 기준 "지난번" 플레이 기록 — 이번 세션에서 새로 한 플레이로는 갱신되지 않는다 */
    getLastPlayed(): { game: TaskType | null; at: string | null } {
        return { game: this.lastPlayedGame, at: this.lastPlayedAt };
    }

    getInputMode(): InputMode {
        return this.inputMode;
    }

    setInputMode(mode: InputMode): void {
        this.inputMode = mode;
    }

    /** 새 참가자 세션 시작 (인트로 → 게임선택 진입 시) — participantId는 로그인 때 이미 설정됨 */
    startNewSession(): void {
        if (!this.participantId) {
            // 안전망: 로그인 없이 씬에 바로 진입한 경우(디버그 등) 임시 participantId 생성
            this.participantId = `AC_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        }
        const now = new Date();
        const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
        this.sessionId = `S_${ymd}_${rand}`;
        this.results.clear();
    }

    getIds(): { participantId: string; sessionId: string; nickname: string } {
        if (!this.participantId) this.startNewSession();
        return { participantId: this.participantId, sessionId: this.sessionId, nickname: this.nickname };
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

    /** 다음 참가자를 위한 완전 초기화(로그인 정보 포함) — ResultScene "처음으로" 버튼에서 호출 */
    reset(): void {
        this.participantId = '';
        this.nickname = '';
        this.sessionId = '';
        this.results.clear();
        this.inputMode = 'gesture';
        this.lastPlayedGame = null;
        this.lastPlayedAt = null;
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
