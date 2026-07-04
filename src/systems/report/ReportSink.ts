import type { FinalReport } from './ReportBuilder';

/**
 * 결과 리포트 저장 인터페이스 — 백엔드가 정해지면 이 인터페이스의
 * 구현체(BackendReportSink)를 만들어 config/reportSink.ts에서 교체한다.
 */
export interface ReportSink {
    submit(report: FinalReport): Promise<void>;
}

/** MVP 스텁: 콘솔 출력 + localStorage 보존 (탭이 닫혀도 리포트 유실 방지) */
export class LocalReportSink implements ReportSink {
    async submit(report: FinalReport): Promise<void> {
        console.log('[LocalReportSink] 최종 리포트:', JSON.stringify(report, null, 2));
        try {
            const key = `attention_cat_report_${report.session_id}`;
            localStorage.setItem(key, JSON.stringify(report));
        } catch (err) {
            console.warn('[LocalReportSink] localStorage 저장 실패:', err);
        }
    }
}
