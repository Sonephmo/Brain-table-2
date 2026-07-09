import type { TrialLogRow } from '../trial/types';

// 개발팀용 명세 4-1 필드명(snake_case) 그대로 — Supabase 테이블 컬럼명과도 일치시킨다
const HEADER = [
    'participant_id', 'session_id', 'game_id', 'block_id', 'block_position',
    'difficulty_level', 'trial_index', 'stimulus_id', 'target_status', 'congruency',
    'expected_movement_type', 'movement_type', 'response_type', 'response_count',
    'stimulus_onset_ms', 'response_timestamp_ms', 'reaction_time_ms', 'tracking_lost',
    'input_mode',
] as const;

function esc(v: string | number | boolean | null): string {
    if (v === null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 시행 단위 로그 → CSV 문자열 (엑셀/구글시트에서 바로 열리는 "시트" 포맷) */
export function trialsToCsv(rows: TrialLogRow[]): string {
    const lines = [HEADER.join(',')];
    for (const r of rows) {
        lines.push([
            esc(r.participantId), esc(r.sessionId), esc(r.gameId), esc(r.blockId), esc(r.blockPosition),
            esc(r.difficultyLevel), esc(r.trialIndex), esc(r.stimulusId), esc(r.targetStatus), esc(r.congruency),
            esc(r.expectedResponse), esc(r.actualResponse), esc(r.responseType), esc(r.responseCount),
            esc(Math.round(r.stimulusOnsetMs)),
            esc(r.responseTimestampMs !== null ? Math.round(r.responseTimestampMs) : null),
            esc(r.reactionTimeMs !== null ? Math.round(r.reactionTimeMs) : null),
            esc(r.trackingLost),
            esc(r.inputMode),
        ].join(','));
    }
    return lines.join('\n') + '\n';
}
