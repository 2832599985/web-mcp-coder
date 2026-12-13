import type { BoardMessage, BoardStallReport, BoardStatus, BoardTask } from '@wmc/shared';

/** 任务或 @提及 超过这么多秒没有动静，就算停滞。 */
export const DEFAULT_STALL_THRESHOLD_SEC = 300;

export interface StallDetectionInput {
  readonly boardId: string;
  readonly boardStatus: BoardStatus;
  readonly tasks: readonly BoardTask[];
  readonly messages: readonly BoardMessage[];
  readonly nowMs: number;
  readonly thresholdSec: number;
}

function idleSecondsSince(nowMs: number, isoTime: string): number {
  return Math.max(0, Math.floor((nowMs - Date.parse(isoTime)) / 1000));
}

/**
 * 纯函数：根据任务与消息判断看板是否停滞，三种情况任一命中即停滞：
 * 1. 进行中 / 待复核的任务太久没更新；
 * 2. 有人被 @ 了，之后在同一频道一直没回话；
 * 3. 所有任务都在等待（待处理或已阻塞），没有一个在推进。
 */
export function computeStallReport(input: StallDetectionInput): BoardStallReport {
  const { tasks, messages, nowMs } = input;
  const thresholdSec = Math.max(1, Math.floor(input.thresholdSec));

  const staleTasks = tasks
    .filter((task) => task.status === 'in_progress' || task.status === 'review')
    .map((task) => ({ task, idleSeconds: idleSecondsSince(nowMs, task.updatedAt) }))
    .filter((entry) => Number.isFinite(entry.idleSeconds) && entry.idleSeconds >= thresholdSec)
    .map((entry) => ({
      taskId: entry.task.id,
      title: entry.task.title,
      assignee: entry.task.assignee,
      status: entry.task.status,
      idleSeconds: entry.idleSeconds,
    }));

  const unansweredMentions: Array<{
    seq: number;
    from: string;
    target: string;
    channel: string;
    idleSeconds: number;
  }> = [];

  messages.forEach((msg, index) => {
    if (msg.mentions.length === 0) {
      return;
    }
    const idleSeconds = idleSecondsSince(nowMs, msg.createdAt);
    if (!Number.isFinite(idleSeconds) || idleSeconds < thresholdSec) {
      return;
    }
    const laterMessages = messages.slice(index + 1);
    for (const target of msg.mentions) {
      if (target === msg.from) {
        continue;
      }
      const repliedLater = laterMessages.some(
        (later) => later.from === target && later.channel === msg.channel,
      );
      if (!repliedLater) {
        unansweredMentions.push({
          seq: msg.seq,
          from: msg.from,
          target,
          channel: msg.channel,
          idleSeconds,
        });
      }
    }
  });

  const hasWaiting = tasks.some((t) => t.status === 'pending' || t.status === 'blocked');
  const hasInProgress = tasks.some((t) => t.status === 'in_progress');
  const allWaiting = hasWaiting && !hasInProgress && input.boardStatus === 'active';
  const stalled =
    staleTasks.length > 0 || unansweredMentions.length > 0 || (allWaiting && tasks.length > 0);

  return {
    boardId: input.boardId,
    stalled,
    thresholdSec,
    staleTasks,
    unansweredMentions,
    allWaiting,
    checkedAt: new Date(nowMs).toISOString(),
  };
}
