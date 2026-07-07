import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FinalReport, GameResult } from './ReportBuilder';
import type { ReportSink } from './ReportSink';
import type { TrialLogRow } from '../trial/types';
import { trialsToCsv } from './csv';

/**
 * 사용자 입력값(시행 단위 로그)과 결과를 두 곳에 저장한다:
 * 1) 로컬: dev/preview 서버의 /api/save-data 미들웨어를 통해 프로젝트 data/ 폴더에
 *    CSV(시트 포맷) + JSON으로 저장 — data/<session_id>/<game_id>.csv 등
 * 2) Supabase: .env.local에 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY가 설정되어
 *    있으면 attention_cat_trials / attention_cat_game_results / attention_cat_final_reports
 *    테이블에 insert (supabase_schema.sql 참고). 설정이 없으면 조용히 건너뛴다.
 *
 * 어느 쪽이 실패해도 게임 진행을 막지 않는다 (전부 fire-and-forget + 콘솔 경고).
 */
class DataExporter implements ReportSink {
    private supabase: SupabaseClient | null = null;
    private supabaseInitTried = false;

    private getSupabase(): SupabaseClient | null {
        if (!this.supabaseInitTried) {
            this.supabaseInitTried = true;
            const url = import.meta.env.VITE_SUPABASE_URL;
            const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
            if (url && key) {
                try {
                    this.supabase = createClient(url, key);
                    console.log('[DataExporter] Supabase 연결 설정됨');
                } catch (err) {
                    console.warn('[DataExporter] Supabase 클라이언트 생성 실패:', err);
                }
            } else {
                console.log('[DataExporter] Supabase 미설정 — 로컬 저장만 사용 (.env.local에 VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY 설정 시 활성화)');
            }
        }
        return this.supabase;
    }

    /** 게임 1개 종료 시 호출 — 시행 로그 CSV + 결과 JSON을 로컬/DB에 저장 */
    async exportGameResult(result: GameResult): Promise<void> {
        const sessionId = result.log[0]?.sessionId ?? 'unknown_session';

        await Promise.allSettled([
            this.saveLocal([
                { path: `${sessionId}/${result.gameId}.csv`, content: trialsToCsv(result.log) },
                { path: `${sessionId}/${result.gameId}_result.json`, content: JSON.stringify(this.gameResultJson(result), null, 2) },
            ]),
            this.saveGameToSupabase(result),
        ]);
    }

    /** 3게임 완주 후 최종 리포트 저장 (ReportSink 인터페이스 — ResultScene에서 호출) */
    async submit(report: FinalReport): Promise<void> {
        // 탭이 닫혀도 유실되지 않도록 localStorage 백업은 항상 유지
        try {
            localStorage.setItem(`attention_cat_report_${report.session_id}`, JSON.stringify(report));
        } catch { /* 저장공간 부족 등 — 무시 */ }

        await Promise.allSettled([
            this.saveLocal([
                { path: `${report.session_id}/final_report.json`, content: JSON.stringify(report, null, 2) },
            ]),
            this.saveFinalToSupabase(report),
        ]);
    }

    // ── 로컬 저장 (vite/save-data-plugin.mjs 미들웨어) ────────────────────────
    private async saveLocal(files: { path: string; content: string }[]): Promise<void> {
        try {
            const res = await fetch('/api/save-data', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ files }),
            });
            const body = await res.json();
            if (!body.ok) throw new Error(body.error);
            console.log('[DataExporter] 로컬 저장 완료:', body.saved);
        } catch (err) {
            console.warn('[DataExporter] 로컬 저장 실패 (dev/preview 서버가 아닐 수 있음):', err);
        }
    }

    // ── Supabase 저장 ──────────────────────────────────────────────────────────
    private async saveGameToSupabase(result: GameResult): Promise<void> {
        const sb = this.getSupabase();
        if (!sb) return;
        try {
            const { error: trialError } = await sb
                .from('attention_cat_trials')
                .insert(result.log.map(r => this.trialRowJson(r)));
            if (trialError) throw trialError;

            const { error: resultError } = await sb
                .from('attention_cat_game_results')
                .upsert(this.gameResultJson(result), { onConflict: 'session_id,game_id' });
            if (resultError) throw resultError;

            console.log(`[DataExporter] Supabase 저장 완료: ${result.gameId} (${result.log.length} trials)`);
        } catch (err) {
            console.warn('[DataExporter] Supabase 저장 실패:', err);
        }
    }

    private async saveFinalToSupabase(report: FinalReport): Promise<void> {
        const sb = this.getSupabase();
        if (!sb) return;
        try {
            const { error } = await sb.from('attention_cat_final_reports').upsert({
                session_id: report.session_id,
                participant_id: report.participant_id,
                report,
            }, { onConflict: 'session_id' });
            if (error) throw error;
            console.log('[DataExporter] Supabase 최종 리포트 저장 완료');
        } catch (err) {
            console.warn('[DataExporter] Supabase 최종 리포트 저장 실패:', err);
        }
    }

    // ── 직렬화 (snake_case — CSV 헤더/DB 컬럼과 통일) ─────────────────────────
    private trialRowJson(r: TrialLogRow) {
        return {
            participant_id: r.participantId,
            session_id: r.sessionId,
            game_id: r.gameId,
            block_id: r.blockId,
            block_position: r.blockPosition,
            difficulty_level: r.difficultyLevel,
            trial_index: r.trialIndex,
            stimulus_id: r.stimulusId,
            target_status: r.targetStatus,
            congruency: r.congruency,
            expected_movement_type: r.expectedResponse,
            movement_type: r.actualResponse,
            response_type: r.responseType,
            response_count: r.responseCount,
            stimulus_onset_ms: Math.round(r.stimulusOnsetMs),
            response_timestamp_ms: r.responseTimestampMs !== null ? Math.round(r.responseTimestampMs) : null,
            reaction_time_ms: r.reactionTimeMs !== null ? Math.round(r.reactionTimeMs) : null,
            tracking_lost: r.trackingLost,
        };
    }

    private gameResultJson(result: GameResult) {
        const first = result.log[0];
        return {
            session_id: first?.sessionId ?? 'unknown_session',
            participant_id: first?.participantId ?? 'unknown',
            game_id: result.gameId,
            score: Math.round(result.score * 10) / 10,
            highest_level_reached: result.highestLevelReached,
            pre_score: Math.round(result.preScore * 10) / 10,
            training_score: Math.round(result.trainingScore * 10) / 10,
            post_score: Math.round(result.postScore * 10) / 10,
            change_score: Math.round(result.changeScore * 10) / 10,
            raw_metrics: result.raw,
            early_late: result.earlyLate,
        };
    }
}

export const dataExporter = new DataExporter();
