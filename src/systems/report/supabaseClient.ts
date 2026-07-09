import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * 앱 전역에서 공유하는 Supabase 클라이언트 싱글턴 (DataExporter, AuthService 공용).
 * .env.local에 VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY가 없으면 null — 호출부는
 * null을 받으면 조용히 건너뛰어야 한다(Supabase는 항상 best-effort 미러링).
 */
let client: SupabaseClient | null = null;
let tried = false;

export function getSupabaseClient(): SupabaseClient | null {
    if (!tried) {
        tried = true;
        const url = import.meta.env.VITE_SUPABASE_URL;
        const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
        if (url && key) {
            try {
                client = createClient(url, key);
            } catch (err) {
                console.warn('[supabaseClient] 클라이언트 생성 실패:', err);
            }
        }
    }
    return client;
}
