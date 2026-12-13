import type { BoardActorRole } from '@wmc/shared';
import { WmcError } from '@wmc/shared';
import { assertWritableBoardActor } from './actor-guard.js';
import type { BoardRuntime } from './board-runtime.js';
import {
  type GlobalBoardLockEntry,
  type GlobalPathLockConflict,
  findGlobalPathLockConflicts,
  normalizeRelativeLockPath,
} from './path-lock.js';

export interface LockCheckOptions {
  /** 当前操作所在的看板；同一看板内同一负责人的任务互不冲突。 */
  readonly currentBoardId?: string | null | undefined;
  readonly actor?: string | null | undefined;
  /** 检查某个任务自己的路径时，排除它本身。 */
  readonly excludeTaskId?: string | undefined;
}

/**
 * 在本机所有活跃看板里查找与目标路径重叠的锁。
 * 比较时把各项目的根目录换算成物理路径（处理父子项目、Windows 大小写），返回结果里只带相对路径。
 */
export function findGlobalLockConflict(
  rt: BoardRuntime,
  targetProjectAlias: string,
  requestedPaths: readonly string[],
  options?: LockCheckOptions,
): GlobalPathLockConflict | null {
  const allActiveBoards = rt.store.listBoards({ status: 'active' });
  if (allActiveBoards.length === 0) {
    return null;
  }

  const entries: GlobalBoardLockEntry[] = allActiveBoards.map((activeBoard) => ({
    boardId: activeBoard.id,
    projectAlias: activeBoard.projectAlias,
    projectRootPath: rt.projectService.get(activeBoard.projectAlias)?.rootPath ?? null,
    tasks: rt.store.listTasks(activeBoard.id),
  }));

  return findGlobalPathLockConflicts(
    targetProjectAlias,
    rt.projectService.get(targetProjectAlias)?.rootPath ?? null,
    requestedPaths,
    entries,
    options,
  );
}

/** 冲突方的可读描述：看板、任务标题、任务编号与负责人。 */
export function describeLockOwner(conflict: GlobalPathLockConflict): string {
  const assignee = conflict.assignee !== null ? `，负责人 ${conflict.assignee}` : '';
  return `看板 ${conflict.boardId} 的任务「${conflict.taskTitle}」（${conflict.taskId}${assignee}）`;
}

export function buildPathLockedError(message: string, conflict: GlobalPathLockConflict): WmcError {
  return new WmcError('PATH_LOCKED', message, {
    statusCode: 409,
    details: {
      boardId: conflict.boardId,
      projectAlias: conflict.projectAlias,
      taskId: conflict.taskId,
      assignee: conflict.assignee,
      lockedBy: conflict.assignee,
      lockedPath: conflict.lockedPath,
      requestedPath: conflict.requestedPath,
    },
  });
}

/** 给任务设置或激活独占路径前检查冲突，冲突时抛出 409 `PATH_LOCKED`。 */
export function assertTaskPathsFree(
  rt: BoardRuntime,
  projectAlias: string,
  paths: readonly string[],
  options: LockCheckOptions,
): void {
  if (paths.length === 0) {
    return;
  }
  const conflict = findGlobalLockConflict(rt, projectAlias, paths, options);
  if (conflict !== null) {
    throw buildPathLockedError(
      `独占路径 "${conflict.requestedPath}" 与${describeLockOwner(conflict)}锁定的 "${conflict.lockedPath}" 重叠`,
      conflict,
    );
  }
}

/**
 * 远端写文件、改文件、删除、移动之前调用：
 * - 声明了只读角色的调用方直接拒绝（403）；
 * - 项目有两块及以上活跃看板却没传 `boardId` 时拒绝猜测（409 `BOARD_AMBIGUOUS`）；
 * - 目标路径落在别人的独占路径里时拒绝（409 `PATH_LOCKED`）。没报身份的调用方不享受任何豁免。
 * 项目没有活跃看板时几乎零开销，行为与没有看板功能时一致。
 */
export function assertPathUnlocked(
  rt: BoardRuntime,
  projectAlias: string,
  relativePath: string,
  actor?: string,
  boardId?: string,
  actorRole?: BoardActorRole,
): void {
  assertWritableBoardActor(actor, actorRole);

  let currentBoardId: string | null = null;
  if (boardId !== undefined && boardId.trim().length > 0) {
    currentBoardId = rt.resolveTargetActiveBoard(projectAlias, boardId).id;
  } else {
    const projectActiveBoards = rt.store.listActiveBoardsByProject(projectAlias);
    if (projectActiveBoards.length >= 2) {
      rt.resolveTargetActiveBoard(projectAlias);
    }
    currentBoardId = projectActiveBoards[0]?.id ?? null;
  }

  const cleaned = relativePath
    .trim()
    .replaceAll('\\', '/')
    .replace(/^\/+|\/+$/gu, '');
  if (cleaned.length === 0 || cleaned === '.') {
    return;
  }

  const normalized = normalizeRelativeLockPath(cleaned);
  const conflict = findGlobalLockConflict(rt, projectAlias, [normalized], {
    currentBoardId,
    actor: actor ?? null,
  });
  if (conflict !== null) {
    throw buildPathLockedError(
      `路径 "${normalized}" 已被${describeLockOwner(conflict)}独占`,
      conflict,
    );
  }
}
