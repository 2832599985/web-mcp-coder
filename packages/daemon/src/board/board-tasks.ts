import { randomUUID } from 'node:crypto';
import type {
  BoardActorRole,
  BoardSummary,
  BoardTask,
  BoardTaskStatus,
  UpdateBoardTaskInput,
  UpsertBoardTaskInput,
} from '@wmc/shared';
import { MAX_REVIEW_REJECTION_ROUNDS, WmcError } from '@wmc/shared';
import { assertWritableBoardActor } from './actor-guard.js';
import type { BoardRuntime } from './board-runtime.js';
import { assertTaskPathsFree } from './path-lock-guard.js';
import { isTaskLockActive, normalizeExclusivePaths } from './path-lock.js';

function requireTask(rt: BoardRuntime, boardId: string, taskId: string): BoardTask {
  const task = rt.store.getTask(boardId, taskId);
  if (task === null) {
    throw new WmcError('BOARD_ERROR', `看板任务不存在：${taskId}`, { statusCode: 404 });
  }
  return task;
}

/**
 * 复核熔断：被打回的次数达到上限且目标状态不是「已完成」时，任务强制转为「已阻塞」，交给协调者处理，
 * 避免实现方和复核方无限来回。
 */
function applyReviewCircuitBreaker(
  reviewRounds: number,
  requestedStatus: BoardTaskStatus,
): { readonly tripped: boolean; readonly status: BoardTaskStatus } {
  const tripped = reviewRounds >= MAX_REVIEW_REJECTION_ROUNDS && requestedStatus !== 'done';
  return { tripped, status: tripped ? 'blocked' : requestedStatus };
}

/** 熔断刚触发（之前还没处于熔断阻塞状态）时，才往看板追加一条系统提醒，避免重复刷屏。 */
function shouldAnnounceCircuitBreaker(previous: BoardTask | null): boolean {
  return (
    previous === null ||
    previous.status !== 'blocked' ||
    previous.reviewRounds < MAX_REVIEW_REJECTION_ROUNDS
  );
}

function appendCircuitBreakerAlert(
  rt: BoardRuntime,
  board: BoardSummary,
  task: BoardTask,
  reviewRounds: number,
): void {
  const channel = board.threads.includes('review')
    ? 'review'
    : board.threads.includes('verify')
      ? 'verify'
      : 'main';
  rt.store.appendMessage({
    boardId: board.id,
    channel,
    from: 'system',
    mentions: task.assignee !== null ? [task.assignee] : [],
    kind: 'system',
    body: `[复核熔断] 任务「${task.title}」（${task.id}）已被打回 ${reviewRounds} 次（上限 ${MAX_REVIEW_REJECTION_ROUNDS} 次），已自动转为已阻塞，请协调者介入。`,
    createdAt: rt.nowIso(),
  });
  rt.emitLatest(board.id, 'message');
}

/** 新建或整体更新任务（协调者使用），设置独占路径前先检查冲突。 */
export function upsertTask(
  rt: BoardRuntime,
  boardId: string,
  input: UpsertBoardTaskInput,
): BoardTask {
  const board = rt.requireActiveBoard(boardId);
  const taskId = input.id?.trim() || `tsk_${randomUUID().replace(/-/g, '').slice(0, 8)}`;
  const existing = rt.store.getTask(board.id, taskId);
  const reviewRounds =
    input.reviewRounds !== undefined
      ? Math.max(0, Math.floor(input.reviewRounds))
      : (existing?.reviewRounds ?? 0);
  const breaker = applyReviewCircuitBreaker(
    reviewRounds,
    input.status ?? existing?.status ?? 'pending',
  );
  const assignee = input.assignee !== undefined ? input.assignee : (existing?.assignee ?? null);
  const paths =
    input.exclusivePaths !== undefined
      ? normalizeExclusivePaths(input.exclusivePaths)
      : (existing?.exclusivePaths ?? []);

  if (isTaskLockActive(breaker.status)) {
    assertTaskPathsFree(rt, board.projectAlias, paths, {
      currentBoardId: board.id,
      actor: assignee,
      excludeTaskId: taskId,
    });
  }

  const saved = rt.store.upsertTask({
    id: taskId,
    boardId: board.id,
    thread: input.thread ?? existing?.thread ?? 'main',
    title: input.title,
    assignee,
    status: breaker.status,
    exclusivePaths: paths,
    summary: input.summary ?? existing?.summary ?? '',
    reviewRounds,
    nowIso: rt.nowIso(),
  });

  if (breaker.tripped && shouldAnnounceCircuitBreaker(existing)) {
    appendCircuitBreakerAlert(rt, board, saved, reviewRounds);
  }
  rt.emitLatest(board.id, 'task');
  return saved;
}

/** 代理认领一个还没人负责的任务；认领自己已有的待处理任务会把它推进到进行中。 */
export function claimTask(
  rt: BoardRuntime,
  boardId: string,
  taskId: string,
  actor: string,
  actorRole?: BoardActorRole,
): BoardTask {
  assertWritableBoardActor(actor, actorRole);
  const board = rt.requireActiveBoard(boardId);
  const existing = requireTask(rt, board.id, taskId);

  if (existing.assignee === actor) {
    if (existing.status !== 'pending') {
      return existing;
    }
    const progressed = rt.store.updateTask(board.id, taskId, {
      status: 'in_progress',
      nowIso: rt.nowIso(),
    });
    if (progressed === null) {
      return existing;
    }
    rt.emitLatest(board.id, 'task');
    return progressed;
  }

  if (existing.assignee !== null) {
    throw new WmcError(
      'BOARD_ERROR',
      `任务「${existing.title}」（${taskId}）已被 "${existing.assignee}" 认领，"${actor}" 不能再认领`,
      { statusCode: 409, details: { taskId, assignee: existing.assignee } },
    );
  }

  assertTaskPathsFree(rt, board.projectAlias, existing.exclusivePaths, {
    currentBoardId: board.id,
    actor,
    excludeTaskId: taskId,
  });

  const updated = rt.store.updateTask(board.id, taskId, {
    assignee: actor,
    status: existing.status === 'pending' ? 'in_progress' : existing.status,
    nowIso: rt.nowIso(),
  });
  if (updated === null) {
    throw new WmcError('BOARD_ERROR', `更新看板任务失败：${taskId}`);
  }
  rt.emitLatest(board.id, 'task');
  return updated;
}

/** 局部更新任务字段；改动独占路径或重新激活任务时检查冲突，并套用复核熔断。 */
export function updateTask(
  rt: BoardRuntime,
  boardId: string,
  taskId: string,
  patch: UpdateBoardTaskInput,
): BoardTask {
  assertWritableBoardActor(patch.actor, patch.actorRole);
  const board = rt.requireActiveBoard(boardId);
  const existing = requireTask(rt, board.id, taskId);

  const reviewRounds =
    patch.reviewRounds !== undefined
      ? Math.max(0, Math.floor(patch.reviewRounds))
      : existing.reviewRounds;
  const breaker = applyReviewCircuitBreaker(reviewRounds, patch.status ?? existing.status);
  const nextAssignee = patch.assignee !== undefined ? patch.assignee : existing.assignee;
  const nextPaths =
    patch.exclusivePaths !== undefined
      ? normalizeExclusivePaths(patch.exclusivePaths)
      : existing.exclusivePaths;

  if (isTaskLockActive(breaker.status)) {
    assertTaskPathsFree(rt, board.projectAlias, nextPaths, {
      currentBoardId: board.id,
      actor: nextAssignee,
      excludeTaskId: taskId,
    });
  }

  const updated = rt.store.updateTask(board.id, taskId, {
    thread: patch.thread,
    title: patch.title,
    assignee: patch.assignee,
    status: patch.status !== undefined || breaker.tripped ? breaker.status : undefined,
    exclusivePaths: patch.exclusivePaths !== undefined ? nextPaths : undefined,
    summary: patch.summary,
    reviewRounds: patch.reviewRounds !== undefined ? reviewRounds : undefined,
    nowIso: rt.nowIso(),
  });
  if (updated === null) {
    throw new WmcError('BOARD_ERROR', `更新看板任务失败：${taskId}`);
  }

  if (breaker.tripped && shouldAnnounceCircuitBreaker(existing)) {
    appendCircuitBreakerAlert(rt, board, updated, reviewRounds);
  }
  rt.emitLatest(board.id, 'task');
  return updated;
}

/** 记一次复核打回：次数加一，达到上限转为已阻塞，否则退回进行中。 */
export function recordReviewRejection(
  rt: BoardRuntime,
  boardId: string,
  taskId: string,
  options?: { readonly reviewer?: string | undefined; readonly reason?: string | undefined },
): BoardTask {
  const board = rt.requireActiveBoard(boardId);
  const existing = requireTask(rt, board.id, taskId);
  const nextRounds = existing.reviewRounds + 1;
  return updateTask(rt, board.id, taskId, {
    reviewRounds: nextRounds,
    status: nextRounds >= MAX_REVIEW_REJECTION_ROUNDS ? 'blocked' : 'in_progress',
    ...(options?.reason !== undefined ? { summary: options.reason } : {}),
  });
}
