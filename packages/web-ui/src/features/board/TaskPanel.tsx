import type { BoardSnapshot } from '@wmc/shared';
import { Lock } from 'lucide-react';
import { Select, StatusDot } from '../../components/ui';
import { AddTaskForm } from './AddTaskForm';
import { TASK_STATUS_LABELS, TASK_STATUS_OPTIONS, TASK_STATUS_TONE } from './boardConstants';
import type { AddTaskInput } from './useBoardActions';

export interface TaskPanelProps {
  readonly snapshot: BoardSnapshot;
  readonly isBoardActive: boolean;
  readonly addingTask: boolean;
  readonly updatingTaskId: string | null;
  readonly onAddTask: (input: AddTaskInput) => Promise<boolean>;
  readonly onChangeStatus: (taskId: string, status: string) => void;
}

/** 任务列表面板：任务、负责人、独占路径锁、行内状态切换，以及新增任务表单。 */
export function TaskPanel({
  snapshot,
  isBoardActive,
  addingTask,
  updatingTaskId,
  onAddTask,
  onChangeStatus,
}: TaskPanelProps) {
  return (
    <section className="wmc-card flex min-w-0 flex-col overflow-hidden xl:col-span-7">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 className="m-0 text-[13px] font-semibold text-[var(--text-primary)]">
          任务列表与独占路径锁
        </h2>
        <span className="font-mono text-[11px] text-[var(--text-muted)]">
          {snapshot.locks.length} 个活跃路径锁
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] text-[var(--text-muted)]">
              <th className="px-3 py-2 font-medium">任务 / 线程</th>
              <th className="px-3 py-2 font-medium">负责人</th>
              <th className="px-3 py-2 font-medium">独占路径锁</th>
              <th className="px-3 py-2 font-medium">状态</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.tasks.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-[var(--text-muted)]">
                  暂无任务
                </td>
              </tr>
            ) : (
              snapshot.tasks.map((task) => (
                <tr
                  key={task.id}
                  className="border-b border-[var(--border-subtle)] last:border-b-0"
                >
                  <td className="px-3 py-2.5 align-top">
                    <div className="min-w-0 break-words font-medium text-[var(--text-primary)]">
                      {task.title}
                    </div>
                    <div className="mt-0.5 break-all font-mono text-[11px] text-[var(--text-muted)]">
                      {task.id} · #{task.thread}
                      {task.reviewRounds > 0 ? ` · 复核轮次: ${task.reviewRounds}` : ''}
                    </div>
                    {task.summary ? (
                      <div className="mt-1 min-w-0 break-words text-[11px] text-[var(--text-secondary)]">
                        {task.summary}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 align-top break-all font-mono text-[11px] text-[var(--text-secondary)]">
                    {task.assignee ?? '未分配'}
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    {task.exclusivePaths.length === 0 ? (
                      <span className="text-[11px] text-[var(--text-faint)]">无</span>
                    ) : (
                      <div className="flex min-w-0 flex-wrap gap-1">
                        {task.exclusivePaths.map((p) => (
                          <span
                            key={p}
                            className="inline-flex max-w-full items-center gap-1 break-all rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
                          >
                            <Lock size={10} aria-hidden="true" className="shrink-0" />
                            <span className="min-w-0 break-all">{p}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="flex flex-col gap-1">
                      <StatusDot
                        tone={TASK_STATUS_TONE[task.status]}
                        label={TASK_STATUS_LABELS[task.status]}
                        pulse={task.status === 'in_progress'}
                      />
                      <Select
                        ariaLabel={`任务 ${task.id} 状态`}
                        value={task.status}
                        disabled={!isBoardActive || updatingTaskId !== null}
                        onChange={(next) => onChangeStatus(task.id, next)}
                        options={TASK_STATUS_OPTIONS}
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isBoardActive ? <AddTaskForm submitting={addingTask} onSubmit={onAddTask} /> : null}
    </section>
  );
}
