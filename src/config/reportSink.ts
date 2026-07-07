import type { ReportSink } from '../systems/report/ReportSink';
import { dataExporter } from '../systems/report/DataExporter';

// DataExporter가 로컬(data/ 폴더 CSV·JSON) + Supabase 저장을 모두 담당한다.
// (Supabase는 .env.local의 VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY 설정 시 활성화)
export const reportSink: ReportSink = dataExporter;
