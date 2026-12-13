import type {
  BoardActorRole,
  BoardMessage,
  BoardSnapshot,
  BoardTask,
  BoardTaskStatus,
  PostBoardMessageInput,
  ReadBoardMessagesQuery,
} from '@wmc/shared';
import { WmcError, isReadOnlyBoardRole } from '@wmc/shared';
import { assertWritableBoardActor } from './actor-guard.js';
import { getBoardSnapshot } from './board-lifecycle.js';
import { postMessage } from './board-messages.js';
import type { BoardRuntime } from './board-runtime.js';
import { claimTask, updateTask } from './board-tasks.js';

/** 只读角色只能往这两个频道发消息，避免干扰实现线程。 */
const READONLY_ALLOWED_CHANNELS: ReadonlySet<string> = new Set(['review', 'verify']);
const READONLY_ALLOWED_KINDS: ReadonlySet<string> = new Set(['review', 'blocker']);

export interface RemoteBoardSnapshotResult {
  readonly active: boolean;
  readonly projectAlias: string;
  readonly snapshot: BoardSnapshot | null;
}

export interface RemoteBoardMessagesResult {
  readonly boardId: string;
  readonly messages: BoardMessage[];
  readonly lastSeq: number;
}

/*
 * 以下函数供公网远端编程 MCP 使用，每个入口都先过项目权限：
 * - 读看板、发消息：项目需开启「读」；
 * - 认领任务、改任务状态：项目需开启「写」（意味着准备改代码）。
 * 远端不能建看板、归档看板、改独占路径或冒充系统消息，这些只在本机控制面开放。
 */

export function getActiveBoardForRemote(
  rt: BoardRuntime,
  projectAlias: string,
  query?: ReadBoardMessagesQuery,
  boardId?: string,
): RemoteBoardSnapshotResult {
  rt.projectService.assertAccess(projectAlias, 'read');
  const trimmedBoardId =
    boardId !== undefined && boardId.trim().length > 0 ? boardId.trim() : undefined;
  if (
    trimmedBoardId === undefined &&
    rt.store.listActiveBoardsByProject(projectAlias).length === 0
  ) {
    return { active: false, projectAlias, snapshot: null };
  }
  const active = rt.resolveTargetActiveBoard(projectAlias, trimmedBoardId);
  return { active: true, projectAlias, snapshot: getBoardSnapshot(rt, active.id, query) };
}

export function readMessagesForRemote(
  rt: BoardRuntime,
  projectAlias: string,
  query?: ReadBoardMessagesQuery,
  boardId?: string,
): RemoteBoardMessagesResult {
  rt.projectService.assertAccess(projectAlias, 'read');
  const board = rt.resolveTargetActiveBoard(projectAlias, boardId);
  return {
    boardId: board.id,
    messages: rt.store.listMessages(board.id, query),
    lastSeq: Math.max(0, board.nextSeq - 1),
  };
}

/**
 * 只读角色发消息时的限制：只能发到复核频道、只能发复核意见或阻塞问题；没指定时自动落到复核频道。
 */
function restrictReadOnlyMessage(
  input: PostBoardMessageInput,
  boardThreads: readonly string[],
): PostBoardMessageInput {
  const channel = input.channel?.trim();
  if (channel !== undefined && channel.length > 0 && !READONLY_ALLOWED_CHANNELS.has(channel)) {
    throw new WmcError(
      'PERMISSION_DENIED',
      `只读角色 "${input.from}" 只能发到 review 或 verify 频道，不能发到 "${channel}"`,
      {
        statusCode: 403,
        details: {
          actor: input.from,
          actorRole: 'readonly',
          channel,
          reason: 'READONLY_ACTOR_CHANNEL_RESTRICTED',
        },
      },
    );
  }
  if (input.kind !== undefined && !READONLY_ALLOWED_KINDS.has(input.kind)) {
    throw new WmcError(
      'PERMISSION_DENIED',
      `只读角色 "${input.from}" 只能发 review 或 blocker 类消息，不能发 "${input.kind}"`,
      {
        statusCode: 403,
        details: {
          actor: input.from,
          actorRole: 'readonly',
          kind: input.kind,
          reason: 'READONLY_ACTOR_KIND_RESTRICTED',
        },
      },
    );
  }
  const fallbackChannel = boardThreads.includes('review') ? 'review' : 'verify';
  return {
    ...input,
    channel: channel !== undefined && channel.length > 0 ? channel : fallbackChannel,
    kind: input.kind ?? 'review',
  };
}

export function postMessageForRemote(
  rt: BoardRuntime,
  projectAlias: string,
  input: PostBoardMessageInput,
  boardId?: string,
): BoardMessage {
  rt.projectService.assertAccess(projectAlias, 'read');
  if (input.kind === 'system') {
    throw new WmcError('PERMISSION_DENIED', '远端代理不能发送系统消息');
  }
  const board = rt.resolveTargetActiveBoard(projectAlias, boardId);
  const effectiveInput = isReadOnlyBoardRole(input.actorRole)
    ? restrictReadOnlyMessage(input, board.threads)
    : input;
  return postMessage(rt, board.id, effectiveInput);
}

export function claimTaskForRemote(
  rt: BoardRuntime,
  projectAlias: string,
  taskId: string,
  actor: string,
  boardId?: string,
  actorRole?: BoardActorRole,
): BoardTask {
  assertWritableBoardActor(actor, actorRole);
  rt.projectService.assertAccess(projectAlias, 'write');
  const board = rt.resolveTargetActiveBoard(projectAlias, boardId);
  return claimTask(rt, board.id, taskId, actor, actorRole);
}

/** 远端代理只能改分配给自己的任务，且只能改状态和进度说明，不能动独占路径。 */
export function updateTaskForRemote(
  rt: BoardRuntime,
  projectAlias: string,
  taskId: string,
  actor: string,
  status: BoardTaskStatus,
  summary?: string,
  boardId?: string,
  actorRole?: BoardActorRole,
): BoardTask {
  assertWritableBoardActor(actor, actorRole);
  rt.projectService.assertAccess(projectAlias, 'write');
  const board = rt.resolveTargetActiveBoard(projectAlias, boardId);
  const existing = rt.store.getTask(board.id, taskId);
  if (existing === null) {
    throw new WmcError('BOARD_ERROR', `看板任务不存在：${taskId}`, { statusCode: 404 });
  }
  if (existing.assignee !== actor) {
    throw new WmcError(
      'PERMISSION_DENIED',
      `任务 "${taskId}" 的负责人是 "${existing.assignee ?? '未分配'}"，"${actor}" 不能修改别人的任务`,
    );
  }
  return updateTask(rt, board.id, taskId, {
    status,
    ...(summary !== undefined ? { summary } : {}),
  });
}
