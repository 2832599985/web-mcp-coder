import type {
  BoardPathLock,
  BoardSnapshot,
  BoardSummary,
  BoardTask,
  CreateBoardInput,
  ReadBoardMessagesQuery,
} from '@wmc/shared';
import { MAX_ACTIVE_BOARDS_PER_PROJECT, WmcError } from '@wmc/shared';
import type { BoardRuntime } from './board-runtime.js';
import { isTaskLockActive, normalizeScopePaths } from './path-lock.js';

/** 从任务列表汇总出当前生效的路径锁（只算未完成、未失败的任务）。 */
function buildLocksFromTasks(tasks: readonly BoardTask[]): BoardPathLock[] {
  return tasks
    .filter((task) => isTaskLockActive(task.status))
    .flatMap((task) =>
      task.exclusivePaths.map((path) => ({
        path,
        taskId: task.id,
        taskTitle: task.title,
        assignee: task.assignee,
        status: task.status,
      })),
    );
}

/**
 * 新建看板：项目必须存在；同一工作流标识不能重复建；每个项目最多同时 `MAX_ACTIVE_BOARDS_PER_PROJECT` 块活跃看板。
 */
export function createBoard(rt: BoardRuntime, input: CreateBoardInput): BoardSummary {
  const project = rt.projectService.get(input.projectAlias);
  if (project === null) {
    throw new WmcError('PROJECT_NOT_FOUND', `项目不存在：${input.projectAlias}`, {
      details: { projectAlias: input.projectAlias },
    });
  }

  const workflowKey =
    input.workflowKey !== undefined && input.workflowKey.trim().length > 0
      ? input.workflowKey.trim()
      : undefined;
  if (workflowKey !== undefined) {
    const existing = rt.store.getActiveBoardByWorkflowKey(input.projectAlias, workflowKey);
    if (existing !== null) {
      throw new WmcError(
        'BOARD_ERROR',
        `项目 "${input.projectAlias}" 已有同一工作流（${workflowKey}）的活跃看板「${existing.title}」（${existing.id}）`,
        {
          statusCode: 409,
          details: {
            reason: 'WORKFLOW_ALREADY_ACTIVE',
            existingBoardId: existing.id,
            projectAlias: input.projectAlias,
            workflowKey,
          },
        },
      );
    }
  }

  const activeBoards = rt.store.listActiveBoardsByProject(input.projectAlias);
  if (activeBoards.length >= MAX_ACTIVE_BOARDS_PER_PROJECT) {
    throw new WmcError(
      'BOARD_ERROR',
      `项目 "${input.projectAlias}" 的活跃看板已达上限（${MAX_ACTIVE_BOARDS_PER_PROJECT} 块），请先归档已完成的看板`,
      {
        statusCode: 409,
        details: {
          reason: 'MAX_ACTIVE_BOARDS_EXCEEDED',
          projectAlias: input.projectAlias,
          maxActiveBoards: MAX_ACTIVE_BOARDS_PER_PROJECT,
          activeBoardIds: activeBoards.map((b) => b.id),
        },
      },
    );
  }

  const created = rt.store.createBoard({
    projectAlias: input.projectAlias,
    title: input.title,
    goal: input.goal,
    workflowKey,
    scopePaths: normalizeScopePaths(input.scopePaths),
    threads: input.threads,
    nowIso: rt.nowIso(),
  });
  rt.emitBoardUpdated(created, 'board');
  return created;
}

/** 归档看板：归档后看板只读，其上全部路径锁随之释放。重复归档直接返回。 */
export function archiveBoard(rt: BoardRuntime, boardId: string): BoardSummary {
  const existing = rt.requireBoard(boardId);
  if (existing.status === 'archived') {
    return existing;
  }
  const archived = rt.store.archiveBoard(boardId, rt.nowIso());
  if (archived === null) {
    throw new WmcError('BOARD_ERROR', `看板不存在：${boardId}`, { statusCode: 404 });
  }
  rt.emitBoardUpdated(archived, 'board');
  return archived;
}

/** 读取看板全貌：看板信息、任务、生效中的路径锁，以及按条件筛选的消息。归档看板的锁已全部释放，返回空列表。 */
export function getBoardSnapshot(
  rt: BoardRuntime,
  boardId: string,
  query?: ReadBoardMessagesQuery,
): BoardSnapshot {
  const board = rt.requireBoard(boardId);
  const tasks = rt.store.listTasks(board.id);
  return {
    board,
    tasks,
    messages: rt.store.listMessages(board.id, query),
    locks: board.status === 'active' ? buildLocksFromTasks(tasks) : [],
    lastSeq: Math.max(0, board.nextSeq - 1),
  };
}
