/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Supabase 프로젝트 URL — .env.local에 설정하면 DB 저장 활성화 */
    readonly VITE_SUPABASE_URL?: string;
    /** Supabase anon 공개 키 */
    readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
