import type {
  BoardActorRole,
  BoardMessage,
  BoardSnapshot,
  BoardStallReport,
  BoardStatus,
  BoardSummary,
  BoardTask,
  BoardTaskStatus,
  CreateBoardInput,
  PostBoardMessageInput,
  ReadBoardMessagesQuery,
  UpdateBoardTaskInput,
  UpsertBoardTaskInput,
} from '@wmc/shared';
import { archiveBoard, createBoard, getBoardSnapshot } from './board-lifecycle.js';
import { postMessage } from './board-messages.js';
import {
  type RemoteBoardMessagesResult,
  type RemoteBoardSnapshotResult,
  claimTaskForRemote,
  getActiveBoardForRemote,
  postMessageForRemote,
  readMessagesForRemote,
  updateTaskForRemote,
} from './board-remote.js';
import { BoardRuntime, type BoardRuntimeOptions } from './board-runtime.js';
import { claimTask, recordReviewRejection, updateTask, upsertTask } from './board-tasks.js';
import { assertPathUnlocked } from './path-lock-guard.js';
import { DEFAULT_STALL_THRESHOLD_SEC, computeStallReport } from './stall-detector.js';

export type BoardServiceOptions = BoardRuntimeOptions;

/**
 * 多代理协作看板的统一入口，供本地主控 MCP、内部 REST（CLI / 桌面端）与远端编程 MCP 调用。
 * 本类只做转发，具体逻辑按职责拆在同目录各文件：
 * - `board-lifecycle.ts`：建看板、归档、读快照；
 * - `board-tasks.ts`：任务增改、认领、复核熔断；
 * - `board-messages.ts`：追加消息；
 * - `stall-detector.ts`：停滞检测；
 * - `path-lock-guard.ts`：写文件前的路径锁检查；
 * - `board-remote.ts`：远端代理可用的受限操作（带项目权限检查）。
 */
export class BoardService {
  private readonly rt: BoardRuntime;

  public constructor(options: BoardServiceOptions) {
    this.rt = new BoardRuntime(options);
  }

  // ---- 看板 ----

  public createBoard(input: CreateBoardInput): BoardSummary {
    return createBoard(this.rt, input);
  }

  public listBoards(filter?: {
    readonly projectAlias?: string | undefined;
    readonly status?: BoardStatus | undefined;
    readonly workflowKey?: string | undefined;
  }): BoardSummary[] {
    return this.rt.store.listBoards(filter);
  }

  public listActiveBoardsByProject(projectAlias: string): BoardSummary[] {
    return this.rt.store.listActiveBoardsByProject(projectAlias);
  }

  public resolveTargetActiveBoard(projectAlias: string, boardId?: string): BoardSummary {
    return this.rt.resolveTargetActiveBoard(projectAlias, boardId);
  }

  public archiveBoard(boardId: string): BoardSummary {
    return archiveBoard(this.rt, boardId);
  }

  public getBoardSnapshot(boardId: string, query?: ReadBoardMessagesQuery): BoardSnapshot {
    return getBoardSnapshot(this.rt, boardId, query);
  }

  // ---- 任务 ----

  public upsertTask(boardId: string, input: UpsertBoardTaskInput): BoardTask {
    return upsertTask(this.rt, boardId, input);
  }

  public claimTask(
    boardId: string,
    taskId: string,
    actor: string,
    actorRole?: BoardActorRole,
  ): BoardTask {
    return claimTask(this.rt, boardId, taskId, actor, actorRole);
  }

  public updateTask(boardId: string, taskId: string, patch: UpdateBoardTaskInput): BoardTask {
    return updateTask(this.rt, boardId, taskId, patch);
  }

  public recordReviewRejection(
    boardId: string,
    taskId: string,
    options?: { readonly reviewer?: string | undefined; readonly reason?: string | undefined },
  ): BoardTask {
    return recordReviewRejection(this.rt, boardId, taskId, options);
  }

  // ---- 消息与停滞检测 ----

  public postMessage(boardId: string, input: PostBoardMessageInput): BoardMessage {
    return postMessage(this.rt, boardId, input);
  }

  public detectStalls(
    boardId: string,
    thresholdSec = DEFAULT_STALL_THRESHOLD_SEC,
  ): BoardStallReport {
    const board = this.rt.requireBoard(boardId);
    const report = computeStallReport({
      boardId: board.id,
      boardStatus: board.status,
      tasks: this.rt.store.listTasks(board.id),
      messages: this.rt.store.listMessages(board.id),
      nowMs: this.rt.nowMs(),
      thresholdSec,
    });
    if (report.stalled) {
      this.rt.emitBoardUpdated(board, 'stall');
    }
    return report;
  }

  // ---- 远端编程 MCP ----

  public assertPathUnlocked(
    projectAlias: string,
    relativePath: string,
    actor?: string,
    boardId?: string,
    actorRole?: BoardActorRole,
  ): void {
    assertPathUnlocked(this.rt, projectAlias, relativePath, actor, boardId, actorRole);
  }

  public getActiveBoardForRemote(
    projectAlias: string,
    query?: ReadBoardMessagesQuery,
    boardId?: string,
  ): RemoteBoardSnapshotResult {
    return getActiveBoardForRemote(this.rt, projectAlias, query, boardId);
  }

  public readMessagesForRemote(
    projectAlias: string,
    query?: ReadBoardMessagesQuery,
    boardId?: string,
  ): RemoteBoardMessagesResult {
    return readMessagesForRemote(this.rt, projectAlias, query, boardId);
  }

  public postMessageForRemote(
    projectAlias: string,
    input: PostBoardMessageInput,
    boardId?: string,
  ): BoardMessage {
    return postMessageForRemote(this.rt, projectAlias, input, boardId);
  }

  public claimTaskForRemote(
    projectAlias: string,
    taskId: string,
    actor: string,
    boardId?: string,
    actorRole?: BoardActorRole,
  ): BoardTask {
    return claimTaskForRemote(this.rt, projectAlias, taskId, actor, boardId, actorRole);
  }

  public updateTaskForRemote(
    projectAlias: string,
    taskId: string,
    actor: string,
    status: BoardTaskStatus,
    summary?: string,
    boardId?: string,
    actorRole?: BoardActorRole,
  ): BoardTask {
    return updateTaskForRemote(
      this.rt,
      projectAlias,
      taskId,
      actor,
      status,
      summary,
      boardId,
      actorRole,
    );
  }
}
