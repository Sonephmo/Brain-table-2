import { getSupabaseClient } from '../report/supabaseClient';
import type { TaskType } from '../trial/types';

/**
 * 닉네임+PIN 로그인 — 진짜 계정처럼 동작한다:
 * 이미 등록된 닉네임이면 PIN이 일치해야 로그인되고(같은 participantId 재사용, 이력 연결),
 * 새 닉네임이면 그 자리에서 계정을 만든다.
 *
 * 판정은 전적으로 로컬 서버(vite/user-store-plugin.mjs, data/users.json)가 담당한다 —
 * 부스가 오프라인이어도 로그인이 반드시 동작해야 하기 때문. Supabase는 로그인 성공 후
 * 백그라운드로 시도하는 미러링일 뿐이며, 실패해도 로그인 흐름에는 영향을 주지 않는다.
 */
export type LoginError = 'INVALID_INPUT' | 'PIN_MISMATCH' | 'LOCAL_UNAVAILABLE';

export type LoginResult =
    | { ok: true; participantId: string; isNew: boolean; lastPlayedGame: TaskType | null; lastPlayedAt: string | null }
    | { ok: false; error: LoginError };

const PIN_PATTERN = /^\d{2,4}$/;
const NICKNAME_MAX = 12;

export async function login(nickname: string, pin: string): Promise<LoginResult> {
    const name = nickname.trim();
    if (!name || name.length > NICKNAME_MAX || !PIN_PATTERN.test(pin)) {
        return { ok: false, error: 'INVALID_INPUT' };
    }

    let body: {
        ok: boolean; participantId?: string; isNew?: boolean; error?: string;
        lastPlayedGame?: TaskType | null; lastPlayedAt?: string | null;
    };
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nickname: name, pin }),
        });
        body = await res.json();
    } catch (err) {
        console.warn('[AuthService] 로컬 로그인 서버에 연결할 수 없음:', err);
        return { ok: false, error: 'LOCAL_UNAVAILABLE' };
    }

    if (!body.ok || !body.participantId) {
        const error: LoginError = body.error === 'PIN_MISMATCH' ? 'PIN_MISMATCH' : 'INVALID_INPUT';
        return { ok: false, error };
    }

    const { participantId, isNew = false, lastPlayedGame = null, lastPlayedAt = null } = body;
    syncToSupabase(name, pin, participantId).catch(() => { /* best-effort — 이미 내부에서 warn 처리 */ });
    return { ok: true, participantId, isNew, lastPlayedGame, lastPlayedAt };
}

/** 게임 1개 종료 시 호출 — "마지막 플레이" 기록 갱신 (로컬 전용, best-effort) */
export async function recordPlay(nickname: string, gameId: TaskType): Promise<void> {
    if (!nickname) return;
    try {
        await fetch('/api/record-play', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nickname, gameId }),
        });
    } catch (err) {
        console.warn('[AuthService] 마지막 플레이 기록 실패:', err);
    }
}

/** 계정 정보를 Supabase에도 남겨둔다(연구용 백업) — 실패해도 로그인 자체는 이미 끝난 뒤라 무해하다 */
async function syncToSupabase(nickname: string, pin: string, participantId: string): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) return;
    try {
        const { error } = await sb.from('attention_cat_users').upsert({
            nickname,
            pin,
            participant_id: participantId,
            last_login_at: new Date().toISOString(),
        }, { onConflict: 'nickname' });
        if (error) throw error;
    } catch (err) {
        console.warn('[AuthService] Supabase 계정 동기화 실패:', err);
    }
}
