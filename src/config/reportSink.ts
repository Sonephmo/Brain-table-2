import { LocalReportSink, type ReportSink } from '../systems/report/ReportSink';

// 백엔드 확정 시 이 한 줄만 BackendReportSink로 교체하면 된다.
export const reportSink: ReportSink = new LocalReportSink();
