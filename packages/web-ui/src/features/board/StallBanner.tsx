import type { BoardStallReport } from '@wmc/shared';
import { AlertTriangle } from 'lucide-react';

/** 停滞检测命中时的告警横幅；未停滞时不渲染任何内容。 */
export function StallBanner({ report }: { readonly report: BoardStallReport | null }) {
  if (!report?.stalled) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-[12px] text-[var(--text-primary)]"
    >
      <AlertTriangle
        size={15}
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-[var(--status-danger)]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 break-words">
        <span className="font-semibold text-[var(--status-danger)]">
          检测到协作停滞（阈值 {report.thresholdSec} 秒）
        </span>
        <span className="text-[var(--text-secondary)]">
          超时未更新任务：{report.staleTasks.length} · 未响应 @提及：
          {report.unansweredMentions.length} · 全员等待：
          {report.allWaiting ? '是' : '否'}
        </span>
      </div>
    </div>
  );
}
